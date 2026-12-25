/**
 * 📍 Эндпоинт: POST /api/visitors/ux
 *
 * Публичный батч UX-сигналов от браузера посетителя (без авторизации):
 * - clicks    — агрегированная сетка кликов (5% документа) + цели кликов;
 * - landmarks — секции-ориентиры страницы (для карты скролла);
 * - ux        — rage_click / dead_click;
 * - fields    — фокусы/ошибки полей формы (только имена полей, без значений);
 * - errors    — ошибки клиента (window.onerror / unhandledrejection).
 *
 * Формат тела:
 * - `{ visitorId, packets: [ { path, clicks?, targets?, landmarks?, ux?, fields?, errors? }, … ] }`
 *   — по пакету на путь страницы (актуальный клиент: все пути одним запросом);
 * - `{ visitorId, path, clicks?, … }` — один пакет (совместимость с закэшированным клиентом).
 *
 * Данные уходят в in-memory реестр визита (server/utils/visitorRegistry.ts) и
 * пишутся в БД общим flush'ем (server/plugins/visitor-flush.ts) вместе с визитом.
 *
 * Защита: формат visitorId, rate limit по IP (вид 'ux', 60/мин), лимит размера тела,
 * фильтр ботов/своих IP/внутренних путей. Публичный путь — PUBLIC_PATHS в auth middleware.
 *
 * Ответ: { success: true, recorded: boolean }
 */

import { defineEventHandler, readBody, createError } from 'h3'
import { getRequestIp } from '../../utils/requestIp'
import { isBotUserAgent } from '../../utils/userAgent'
import {
  isExcludedIp,
  isExcludedPath,
  isNonBrowserClient,
  isRateLimited,
  resolveVisitorId
} from '../../utils/visitorGuard'
import { recordVisitorUx } from '../../utils/visitorRegistry'
import { scheduleVisitorsBroadcast } from '../../utils/visitor-broadcast'

/** Максимальный размер тела запроса (пакеты с кликами/ошибками; защита от спама) */
const MAX_BODY_BYTES = 32 * 1024
/** Максимум пакетов (путей) в одном запросе */
const MAX_PACKETS = 12

/**
 * Достать пакеты из тела: актуальный формат `{ visitorId, packets: [...] }`,
 * старый (закэшированный клиент) — всё тело = один пакет.
 */
function extractPackets(body: Record<string, unknown>): Record<string, unknown>[] {
  const raw = body.packets
  if (!Array.isArray(raw)) return [body]
  return raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item))
    .slice(0, MAX_PACKETS)
}

export default defineEventHandler(async (event) => {
  if (event.method === 'OPTIONS') return null
  if (event.method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  }

  const ipAddress = getRequestIp(event)
  if (isRateLimited('ux', ipAddress)) {
    throw createError({ statusCode: 429, statusMessage: 'Too Many Requests' })
  }

  const contentLength = Number(event.headers.get('content-length') || 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { success: true, recorded: false }
  }

  const body = (await readBody(event).catch(() => null)) as Record<string, unknown> | null
  const visitorId = resolveVisitorId(body?.visitorId)
  if (!body || !visitorId) return { success: true, recorded: false }

  const userAgent = event.headers.get('user-agent') || ''
  if (
    isBotUserAgent(userAgent) ||
    isNonBrowserClient(event.headers) ||
    isExcludedIp(ipAddress)
  ) {
    return { success: true, recorded: false }
  }

  let recorded = false
  for (const packet of extractPackets(body)) {
    // Внутренние страницы (кабинет/логин) в UX-аналитику не попадают
    if (isExcludedPath(packet.path)) continue

    const record = recordVisitorUx({
      visitorId,
      path: packet.path,
      clicks: packet.clicks,
      targets: packet.targets,
      landmarks: packet.landmarks,
      ux: packet.ux,
      fields: packet.fields,
      errors: packet.errors
    })
    if (record) recorded = true
  }

  if (recorded) scheduleVisitorsBroadcast()
  return { success: true, recorded }
})
