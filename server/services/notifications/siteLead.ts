// server/services/notifications/siteLead.ts
/**
 * Сборка уведомления «Заявка с сайта» из данных формы (/api/send-message).
 *
 * Чистая функция без БД и h3 — покрывается unit-тестом (tests/notifications.test.ts):
 * заголовок, текст, ссылка на визит в «Онлайн», снимок payload и ключ идемпотентности.
 *
 * ⚠️ Сырые события аналитики (site_visitor_events) не изменяются: уведомление —
 * отдельная запись со снимком нужных полей и мягкой ссылкой на визит.
 */
import {
  NOTIFICATION_BODY_MAX,
  NOTIFICATION_LINK_MAX,
  NOTIFICATION_TITLE_MAX
} from 'shared/constants/notifications'
import type { NotificationPayload } from 'shared/types/notifications'

/** Данные заявки, доступные в момент отправки формы */
export interface SiteLeadInput {
  name?: string | null
  phone?: string | null
  /** Источник формы (meta.source: 'footer', 'calculator'…) */
  source?: string | null
  /** Текст заявки из формы */
  message?: string | null
  comment?: string | null
  /** Страница, с которой отправлена форма */
  path?: string | null
  visitorId?: string | null
  /** ID визита в реестре (совпадает с session_id в site_visitor_events) */
  sessionId?: string | null
  /** Канал визита (подпись: «Яндекс», «Прямой заход»…) */
  channelLabel?: string | null
  landingPath?: string | null
  pagesCount?: number | null
  /** Метка времени для dedupe-ключа (мс), по умолчанию Date.now() */
  now?: number
}

export interface SiteLeadNotificationDraft {
  title: string
  body: string
  link: string | null
  payload: NotificationPayload
  dedupeKey: string | null
}

/** Сколько символов текста заявки кладём в уведомление */
const MESSAGE_SNIPPET_MAX = 240
/** Окно дедупликации (мс): двойной клик/ретрай в пределах минуты — один дубль */
const DEDUPE_WINDOW_MS = 60_000
/** Максимальная длина dedupe_key (под размер колонки) */
const DEDUPE_KEY_MAX = 128

function clean(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

function clamp(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

/**
 * Ссылка на визит в «Онлайн»: открывает карточку визита/посетителя
 * (Analytics.vue читает query session/visitor).
 */
export function buildOnlineVisitLink(visitorId?: string | null, sessionId?: string | null): string {
  const params = new URLSearchParams()
  if (sessionId) params.set('session', sessionId)
  if (visitorId) params.set('visitor', visitorId)
  const qs = params.toString()
  return clamp(`/cabinet/online${qs ? `?${qs}` : ''}`, NOTIFICATION_LINK_MAX)
}

export function buildSiteLeadNotification(input: SiteLeadInput): SiteLeadNotificationDraft {
  const name = clean(input.name)
  const phone = clean(input.phone)
  const source = clean(input.source)
  const path = clean(input.path)
  const message = clean(input.message)
  const channelLabel = clean(input.channelLabel)
  const landingPath = clean(input.landingPath)
  const visitorId = clean(input.visitorId)
  const sessionId = clean(input.sessionId)

  const title = clamp(
    name ? `Заявка с сайта — ${name}` : 'Заявка с сайта',
    NOTIFICATION_TITLE_MAX
  )

  const lines: string[] = []
  if (phone) lines.push(`Телефон: ${phone}`)
  if (source) lines.push(`Форма: ${source}`)
  if (path) lines.push(`Страница: ${path}`)
  if (channelLabel) lines.push(`Канал: ${channelLabel}`)
  if (message) lines.push('', clamp(message, MESSAGE_SNIPPET_MAX))
  const body = clamp(lines.join('\n'), NOTIFICATION_BODY_MAX)

  const payload: NotificationPayload = {
    name: name || null,
    phone: phone || null,
    source: source || null,
    path: path || null,
    message: message ? clamp(message, MESSAGE_SNIPPET_MAX) : null,
    channelLabel: channelLabel || null,
    landingPath: landingPath || null,
    pagesCount: typeof input.pagesCount === 'number' ? input.pagesCount : null,
    visitorId: visitorId || null,
    sessionId: sessionId || null
  }

  const link = sessionId || visitorId ? buildOnlineVisitLink(visitorId, sessionId) : null

  // Дедуп только для известного визита: двойная отправка одной формы в пределах
  // минуты даёт один ключ. Без визита не склеиваем (нельзя отличить дубль от
  // второй реальной заявки).
  let dedupeKey: string | null = null
  if (visitorId && sessionId) {
    const bucket = Math.floor((input.now ?? Date.now()) / DEDUPE_WINDOW_MS)
    dedupeKey = `lead:${sessionId}:${visitorId}:${source || 'form'}:${bucket}`.slice(0, DEDUPE_KEY_MAX)
  }

  return { title, body, link, payload, dedupeKey }
}
