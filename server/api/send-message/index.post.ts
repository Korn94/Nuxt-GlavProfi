// server/api/send-message/index.post.ts
import { defineEventHandler, readBody, readMultipartFormData, createError, getCookie } from 'h3'
import nodemailer from 'nodemailer'
import { Api, InputFile } from 'node-telegram-bot-api'
import { isBotUserAgent } from '../../utils/userAgent'
import { isNonBrowserClient, resolveVisitorId } from '../../utils/visitorGuard'
import { getVisitorContext, recordVisitorEvent } from '../../utils/visitorRegistry'
import { scheduleVisitorsBroadcast } from '../../utils/visitor-broadcast'
import { notifySiteLead } from '../../services/notifications/service'

interface ParsedFields {
  message?: string
  name?: string
  phone?: string
  comment?: string
  source?: string
  visitorId?: string
}

/** Экранирование для Telegram (parse_mode: HTML) и HTML-письма */
function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Блок «Источник визита» для заявки: откуда пришёл, сколько страниц смотрел,
 * какой по счёту визит. Пустая строка, если посетитель неизвестен.
 */
function buildVisitContext(visitorId: string | null): { text: string; html: string } {
  const ctx = getVisitorContext(visitorId)
  if (!ctx) return { text: '', html: '' }

  const parts = [
    `Канал: ${ctx.channelLabel}`,
    ctx.utmCampaign ? `Кампания: ${ctx.utmCampaign}` : '',
    ctx.referrerHost ? `Реферер: ${ctx.referrerHost}` : '',
    `Визит №${ctx.visitNumber}`,
    `Страниц: ${ctx.pagesCount}`,
    `Вход: ${ctx.landingPath}`,
    `На сайте: ${Math.round(ctx.activeSeconds / 60) || '<1'} мин`
  ].filter(Boolean)

  const text = `\n\n📊 ${parts.join(' · ')}`
  return { text: escapeHtml(text), html: escapeHtml(parts.join(' · ')) }
}

interface ParsedFile {
  name: string
  filename: string
  data: Buffer
  type: string
}

/** Путь страницы из Referer — fallback, если визит посетителя не отслеживается */
function refererPath(event: { headers: Headers }): string | null {
  const ref = event.headers.get('referer')
  if (!ref) return null
  try {
    return new URL(ref).pathname || null
  } catch {
    return null
  }
}

export default defineEventHandler(async (event) => {
  if (event.method === 'OPTIONS') return null
  if (event.method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  }

  try {
    const contentType = event.headers.get('content-type') || ''
    const isMultipart = contentType.includes('multipart/form-data')

    let fields: ParsedFields = {}
    let files: ParsedFile[] = []

    // === Парсинг тела запроса ===
    if (isMultipart) {
      // FormData (с файлами или без)
      const parts = (await readMultipartFormData(event)) || []

      for (const part of parts) {
        const key = part.name
        if (!key) continue

        if (part.filename) {
          // ✅ Это файл — добавляем в массив (поддержка и 'file', и 'files')
          files.push({
            name: key,
            filename: part.filename,
            data: Buffer.from(part.data),
            type: part.type || 'application/octet-stream',
          })
        } else {
          // Это обычное текстовое поле
          ;(fields as any)[key] = part.data.toString('utf-8')
        }
      }
    } else {
      // JSON (обратная совместимость)
      const body = await readBody(event)
      fields = body || {}
    }

    const { message: rawMessage, name, phone, comment } = fields

    if (!rawMessage) {
      throw createError({ statusCode: 400, statusMessage: 'Message is required' })
    }

    // 📊 Связь заявки с визитом: visitor_id приходит в cookie (уходит с каждым запросом)
    // либо явным полем visitorId. Фиксируем событие form_submit и дописываем источник в заявку.
    const visitorId = resolveVisitorId(fields.visitorId) || resolveVisitorId(getCookie(event, 'visitor_id'))
    const visitContext = buildVisitContext(visitorId)
    // 🤖 Событие form_submit фиксируем только для настоящего браузера, чтобы скрипт
    // не мог «накрутить» конверсию без реального визита.
    const userAgent = event.headers.get('user-agent') || ''
    if (visitorId && !isBotUserAgent(userAgent) && !isNonBrowserClient(event.headers)) {
      const recorded = recordVisitorEvent({
        visitorId,
        type: 'form_submit',
        meta: { source: fields.source || null }
      })
      if (recorded) scheduleVisitorsBroadcast()
    }
    const message = `${rawMessage}${visitContext.text}`

    // 🔔 Уведомление в центр уведомлений кабинета (колокольчик + /cabinet/notifications).
    // Запускаем в фоне и не даём упасть основной отправке: если уведомление не
    // создалось, заявка всё равно уходит в почту/Telegram. Создаём независимо
    // от результата каналов — так заявка не теряется, даже если почта и Telegram
    // недоступны (запись в БД останется в кабинете).
    const notifyCabinet = async () => {
      try {
        const visit = getVisitorContext(visitorId)
        await notifySiteLead({
          name,
          phone,
          source: fields.source,
          message: rawMessage,
          comment,
          path: visit?.activePath || refererPath(event),
          visitorId,
          sessionId: visit?.sessionId ?? null,
          channelLabel: visit?.channelLabel ?? null,
          landingPath: visit?.landingPath ?? null,
          pagesCount: visit?.pagesCount ?? null
        })
      } catch (e: any) {
        console.warn('⚠️ Не удалось создать уведомление о заявке:', e?.message || e)
      }
    }
    notifyCabinet().catch(() => {})

    const config = useRuntimeConfig()

    // --- 1. Telegram ---
    // v2 node-telegram-bot-api: вместо TelegramBot — Api (polling не нужен),
    // у каждого метода один объект параметров, файлы передаются через InputFile.
    const sendTelegram = async () => {
      const botToken = config.telegramBotToken
      const chatId = config.telegramChatId

      if (!botToken || !chatId) return false

      try {
        const api = new Api(botToken, {
          // Telegram в РФ может «висеть» — не даём фоновой отправке зависнуть.
          timeoutMs: 10_000,
          // Одна повторная попытка на транзиентные сбои (сеть/5xx/429).
          maxRetries: 1,
        })

        // ✅ Сначала отправляем текстовое сообщение с деталями заявки
        await api.sendMessage({
          chat_id: chatId,
          text: message,
          parse_mode: 'HTML',
          // v1: disable_web_page_preview → в Bot API это link_preview_options
          link_preview_options: { is_disabled: true },
        })

        // ✅ Затем все файлы отдельными сообщениями (документами)
        for (const f of files) {
          await api.sendDocument({
            chat_id: chatId,
            document: new InputFile(f.data, {
              filename: f.filename,
              contentType: f.type,
            }),
          })
        }

        console.log(
          '✅ Telegram: OK',
          files.length > 0 ? `(с ${files.length} файл(ами))` : ''
        )
        return true
      } catch (e: any) {
        console.warn('⚠️ Telegram failed (non-critical):', e.message)
        return false
      }
    }

    // --- 2. Email ---
    const sendEmail = async () => {
      const emailConfig = config.email
      if (!emailConfig.host || !emailConfig.user || !emailConfig.to) {
        console.warn('⚠️ Email not configured')
        return false
      }

      const transporter = nodemailer.createTransport({
        host: emailConfig.host,
        port: emailConfig.port,
        secure: emailConfig.secure,
        auth: { user: emailConfig.user, pass: emailConfig.pass },
      })

      // ✅ Все файлы во вложении
      const attachments = files.map((f) => ({
        filename: f.filename,
        content: f.data,
        contentType: f.type,
      }))

      // Формируем блок файлов для HTML-письма
      const filesHtmlRow = files.length > 0
        ? `<tr>
            <td style="padding:8px;background:#f9f9f9;font-weight:bold;vertical-align:top">
              Файлы (${files.length}):
            </td>
            <td style="padding:8px">
              ${files.map((f) => `📎 ${f.filename}`).join('<br/>')}
            </td>
          </tr>`
        : ''

      await transporter.sendMail({
        from: emailConfig.from,
        to: emailConfig.to,
        subject: `🔥 Новая заявка: ${name || 'Аноним'}`,
        text: message,
        html: `
          <div style="font-family:sans-serif;max-width:600px">
            <h2 style="color:#00c3f5">Заявка с сайта ГлавПрофи</h2>
            <table style="width:100%;border-collapse:collapse;margin-top:20px">
              <tr>
                <td style="padding:8px;background:#f9f9f9;font-weight:bold">Имя:</td>
                <td style="padding:8px">${name || '-'}</td>
              </tr>
              <tr>
                <td style="padding:8px;background:#f9f9f9;font-weight:bold">Телефон:</td>
                <td style="padding:8px">
                  <a href="tel:${phone?.replace(/\D/g, '') || ''}">${phone || '-'}</a>
                </td>
              </tr>
              <tr>
                <td style="padding:8px;background:#f9f9f9;font-weight:bold;vertical-align:top">
                  Комментарий:
                </td>
                <td style="padding:8px;white-space:pre-line;font-family:monospace;font-size:13px;line-height:1.5">
                  ${comment || '-'}
                </td>
              </tr>
              ${visitContext.html ? `<tr>
                <td style="padding:8px;background:#f9f9f9;font-weight:bold;vertical-align:top">Источник визита:</td>
                <td style="padding:8px;font-size:13px">${visitContext.html}</td>
              </tr>` : ''}
              ${filesHtmlRow}
            </table>
          </div>`,
        attachments,
      })

      console.log(
        '✅ Email: OK',
        files.length > 0 ? `(с ${files.length} файл(ами))` : ''
      )
      return true
    }

    // Запускаем отправку:
    // Telegram в РФ может «висеть» или быть недоступен, поэтому НЕ ждём его —
    // запускаем в фоне, а отвечаем клиенту после отправки по надёжному каналу (email).
    const telegramPromise = sendTelegram()
    // Фоновый промис не должен вызывать unhandled rejection (sendTelegram сам ловит ошибки)
    telegramPromise.catch(() => {})

    // Email — основной канал: ждём именно его результат
    const emailOk = await sendEmail().catch(() => false)

    // Если письмо ушло — telegram продолжает выполняться в фоне (не блокирует ответ).
    // Если email не сработал — дождёмся telegram, чтобы заявка не потерялась.
    const telegramOk = emailOk
      ? 'background'
      : (await telegramPromise.catch(() => false)) ? 'sent' : 'blocked'

    return {
      success: emailOk,
      channels: {
        email: emailOk ? 'sent' : 'failed',
        telegram: telegramOk,
      },
      filesAttached: files.length,
    }
  } catch (error: any) {
    console.error('Critical error:', error)
    throw createError({ statusCode: 500, statusMessage: error.message })
  }
})
