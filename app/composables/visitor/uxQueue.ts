// app/composables/visitor/uxQueue.ts
/**
 * Очередь UX-сигналов браузера (клики, цели, ориентиры, rage/dead, поля форм, ошибки).
 *
 * Зачем очередь: нельзя слать запрос на каждый клик — rate limit и нагрузка.
 * Сигналы агрегируются в памяти по путям страниц и уходят одним пакетом:
 * - вместе с пингом (раз в 30 с) и при смене маршрута;
 * - через sendBeacon при скрытии/закрытии вкладки.
 *
 * Лимиты на буфер защищают от разрастания памяти и размера запроса.
 * Отправка best-effort: ошибки сети глушатся (телеметрия не ломает страницу).
 */

import { isExcludedPath, readVisitorIdFromCookie, visitorId } from './trackerCore'
import { normalizeClickBucket } from 'shared/utils/behavior'

/** Публичный батч-эндпоинт UX-сигналов */
export const UX_URL = '/api/visitors/ux'

/** Максимум буферов путей (при переполнении старый вытесняется) */
const MAX_BUFFERS = 8
/** Ячеек кликов на путь в буфере */
const MAX_CLICK_CELLS = 150
/** Целей кликов на путь в буфере */
const MAX_TARGETS = 40
/** Rage/dead в одном пакете */
const MAX_UX_PER_PACKET = 10
/** Событий полей формы в одном пакете */
const MAX_FIELDS_PER_PACKET = 30
/** Ошибок клиента в одном пакете */
const MAX_ERRORS_PER_PACKET = 5

export interface UxEventPayload {
  type: 'rage_click' | 'dead_click'
  target?: string
  tag?: string
  count?: number
  area?: string
}

export interface FieldEventPayload {
  type: 'focus' | 'error'
  source: string
  field: string
  reason?: string
}

export interface ClientErrorPayload {
  message: string
  source?: string
  line?: number
  col?: number
  stack?: string
}

export interface LandmarkPayload {
  id?: string
  label: string
  /** Верх секции в % от прокручиваемой высоты (шкала maxScrollPct) */
  top: number
  /** Верх секции в % от высоты документа (шкала тепловой карты кликов) */
  docTop?: number
}

interface PathBuffer {
  path: string
  clicks: Map<string, { x: number; y: number; clicks: number }>
  targets: Map<string, number>
  ux: UxEventPayload[]
  fields: FieldEventPayload[]
  errors: ClientErrorPayload[]
  landmarks: LandmarkPayload[] | null
}

/** Общий выключатель (устанавливается из useVisitorTracker по runtimeConfig) */
let queueEnabled = true

export function setUxQueueEnabled(value: boolean): void {
  queueEnabled = value
}

const buffers = new Map<string, PathBuffer>()

/** Нормализованный ключ пути для группировки (без query/hash) */
function pathKey(path: string): string {
  const base = (path || '/').split('#')[0]!.split('?')[0]!.trim() || '/'
  const withSlash = base.startsWith('/') ? base : `/${base}`
  return (withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash).slice(0, 300) || '/'
}

function bufferFor(path: string): PathBuffer | null {
  if (typeof window === 'undefined') return null
  const key = pathKey(path)
  if (isExcludedPath(key)) return null
  let buf = buffers.get(key)
  if (!buf) {
    buf = { path: key, clicks: new Map(), targets: new Map(), ux: [], fields: [], errors: [], landmarks: null }
    buffers.set(key, buf)
    // Вытесняем самые старые буферы, чтобы не копить память
    while (buffers.size > MAX_BUFFERS) {
      const oldest = buffers.keys().next().value
      if (oldest === undefined) break
      buffers.delete(oldest)
    }
  }
  return buf
}

/** Клик: координаты в % от документа приводятся к сетке 5% */
export function queueClick(path: string, xPct: number, yPct: number): void {
  if (!queueEnabled) return
  const buf = bufferFor(path)
  if (!buf) return
  const x = normalizeClickBucket(xPct)
  const y = normalizeClickBucket(yPct)
  const key = `${x}:${y}`
  const existing = buf.clicks.get(key)
  if (existing) {
    existing.clicks++
    return
  }
  if (buf.clicks.size >= MAX_CLICK_CELLS) return
  buf.clicks.set(key, { x, y, clicks: 1 })
}

/** Клик по интерактивному элементу: подпись до 40 символов */
export function queueClickTarget(path: string, label: string): void {
  if (!queueEnabled) return
  const buf = bufferFor(path)
  if (!buf) return
  const clean = (label || '').replace(/\s+/g, ' ').trim().slice(0, 40)
  if (!clean) return
  const current = buf.targets.get(clean) || 0
  if (current === 0 && buf.targets.size >= MAX_TARGETS) return
  buf.targets.set(clean, current + 1)
}

/** Rage/dead click (лимит на пакет) */
export function queueUxEvent(path: string, event: UxEventPayload): void {
  if (!queueEnabled) return
  const buf = bufferFor(path)
  if (!buf) return
  if (buf.ux.length >= MAX_UX_PER_PACKET * 2) return
  buf.ux.push(event)
}

/** Событие поля формы (фокус/ошибка) */
export function queueFieldEvent(path: string, event: FieldEventPayload): void {
  if (!queueEnabled) return
  const buf = bufferFor(path)
  if (!buf) return
  if (buf.fields.length >= MAX_FIELDS_PER_PACKET * 2) return
  buf.fields.push(event)
}

/** Ошибка клиента */
export function queueClientError(path: string, error: ClientErrorPayload): void {
  if (!queueEnabled) return
  const buf = bufferFor(path)
  if (!buf) return
  if (buf.errors.length >= MAX_ERRORS_PER_PACKET * 2) return
  buf.errors.push(error)
}

/** Секции-ориентиры страницы (заменяют предыдущие для этого пути) */
export function queueLandmarks(path: string, items: LandmarkPayload[]): void {
  if (!queueEnabled) return
  const buf = bufferFor(path)
  if (!buf) return
  buf.landmarks = items
}

/** Забрать накопленное из буфера в payload запроса (отправленные части очищаются) */
function takePayload(buf: PathBuffer): Record<string, unknown> {
  const payload: Record<string, unknown> = { path: buf.path }

  if (buf.clicks.size) {
    payload.clicks = [...buf.clicks.values()].map(c => ({ x: c.x, y: c.y, clicks: c.clicks }))
    buf.clicks.clear()
  }
  if (buf.targets.size) {
    payload.targets = [...buf.targets.entries()].map(([label, clicks]) => ({ label, clicks }))
    buf.targets.clear()
  }
  if (buf.ux.length) payload.ux = buf.ux.splice(0, MAX_UX_PER_PACKET)
  if (buf.fields.length) payload.fields = buf.fields.splice(0, MAX_FIELDS_PER_PACKET)
  if (buf.errors.length) payload.errors = buf.errors.splice(0, MAX_ERRORS_PER_PACKET)
  if (buf.landmarks && buf.landmarks.length) {
    payload.landmarks = buf.landmarks
    buf.landmarks = null
  }
  return payload
}

function isBufferEmpty(buf: PathBuffer): boolean {
  return (
    !buf.clicks.size &&
    !buf.targets.size &&
    !buf.ux.length &&
    !buf.fields.length &&
    !buf.errors.length &&
    !(buf.landmarks && buf.landmarks.length)
  )
}

/** Максимум символов JSON в одном запросе (сервер режет тело по 32 КБ; кириллица = 2 байта) */
const MAX_REQUEST_CHARS = 10 * 1024

/**
 * Отправить пачку пакетов (по пакету на путь страницы) одним запросом:
 * `{ visitorId, packets: [ { path, clicks?, targets?, … }, … ] }`.
 * beacon — переживает закрытие вкладки; fetch keepalive — обычный путь.
 */
function sendPackets(packets: Record<string, unknown>[], preferBeacon: boolean): void {
  if (!packets.length) return
  const id = visitorId.value || readVisitorIdFromCookie()
  if (!id) return
  const body = JSON.stringify({ visitorId: id, packets })
  try {
    if (preferBeacon && typeof navigator.sendBeacon === 'function') {
      const ok = navigator.sendBeacon(UX_URL, new Blob([body], { type: 'application/json' }))
      if (ok) return
    }
    fetch(UX_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true
    }).catch(() => {})
  } catch {
    // молча — телеметрия не должна ломать страницу
  }
}

/** Есть ли что отправлять (для диагностики) */
export function hasQueuedUx(): boolean {
  for (const buf of buffers.values()) {
    if (!isBufferEmpty(buf)) return true
  }
  return false
}

/**
 * Отправить накопленные UX-сигналы: все пути — ОДНОЙ пачкой `packets` (один запрос),
 * и только если JSON не влезает в лимит тела — несколькими запросами.
 * Вызывается вместе с пингом, при смене маршрута и на pagehide/скрытии вкладки.
 *
 * @param opts.beacon true — предпочесть sendBeacon (закрытие вкладки)
 */
export function flushUxQueue(opts: { beacon?: boolean } = {}): void {
  if (typeof window === 'undefined') return
  const preferBeacon = opts.beacon === true
  const packets: Record<string, unknown>[] = []
  let chars = 0

  const flushPackets = (): void => {
    if (!packets.length) return
    sendPackets(packets.splice(0, packets.length), preferBeacon)
    chars = 0
  }

  for (const [key, buf] of [...buffers.entries()]) {
    if (isBufferEmpty(buf)) {
      buffers.delete(key)
      continue
    }
    const payload = takePayload(buf)
    const size = JSON.stringify(payload).length
    // Не влезает в оставшийся лимит — отправляем накопленное отдельным запросом
    if (packets.length && chars + size > MAX_REQUEST_CHARS) flushPackets()
    packets.push(payload)
    chars += size
    if (isBufferEmpty(buf)) buffers.delete(key)
  }
  flushPackets()
}
