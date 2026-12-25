// server/utils/visitorUx.ts
/**
 * 🧹 Чистые хелперы сбора UX-сигналов (без состояния и БД).
 *
 * Принимают сырые данные из POST /api/visitors/ux и приводят к безопасному виду:
 * - лимиты количеств (защита реестра и БД от спама);
 * - обрезка строк, удаление query-строк из URL/стека (приватность);
 * - fingerprint ошибки клиента для группировки.
 *
 * Используется в visitorRegistry.ts (recordVisitorUx) и покрывается тестами.
 */

import { createHash } from 'node:crypto'
import { normalizeClickBucket } from '../../shared/utils/behavior'
import {
  FORM_FIELD_ERROR_EVENT_TYPE,
  FORM_FIELD_FOCUS_EVENT_TYPE,
  DEAD_CLICK_EVENT_TYPE,
  RAGE_CLICK_EVENT_TYPE
} from '../../shared/constants/visitorEvents'

// ============================================
// ЛИМИТЫ
// ============================================

/** Ячеек тепловой карты на визит (в pending) */
export const UX_MAX_CLICK_BUCKETS = 400
/** Целей кликов на визит */
export const UX_MAX_CLICK_TARGETS = 60
/** Секций-ориентиров на страницу */
export const UX_MAX_LANDMARKS = 30
/** Ошибок клиента на визит */
export const UX_MAX_ERRORS = 12
/** Событий rage/dead на визит */
export const UX_MAX_UX_EVENTS = 12
/** Событий полей формы на визит */
export const UX_MAX_FIELD_EVENTS = 60
/** Потолок элементов в одном HTTP-запросе (до записи в реестр) */
export const UX_REQUEST_MAX_ITEMS = 200

/** Максимальная длина подписи кликнутого элемента (согласовано: до 40 символов) */
export const UX_TARGET_MAX_LEN = 40
/** Максимальная длина сообщения ошибки клиента */
export const UX_ERROR_MESSAGE_MAX_LEN = 300
/** Максимальная длина стека ошибки клиента */
export const UX_ERROR_STACK_MAX_LEN = 800

// ============================================
// ТИПЫ
// ============================================

export interface ClickBucketRow {
  x: number
  y: number
  clicks: number
}

export interface ClickTargetRow {
  label: string
  clicks: number
}

export interface LandmarkRow {
  id: string
  label: string
  /** Верх секции в % от прокручиваемой высоты (шкала maxScrollPct) */
  top: number
  /** Верх секции в % от полной высоты документа (шкала тепловой карты кликов) */
  docTop?: number
}

export interface ClientErrorRow {
  fingerprint: string
  message: string
  source: string | null
  line: number | null
  col: number | null
  stack: string | null
  /** Путь страницы, на которой произошла ошибка */
  path: string
  /** ISO */
  createdAt: string
}

export interface UxEventRow {
  type: typeof RAGE_CLICK_EVENT_TYPE | typeof DEAD_CLICK_EVENT_TYPE
  meta: Record<string, string | number | boolean | null>
}

export interface FieldEventRow {
  type: typeof FORM_FIELD_FOCUS_EVENT_TYPE | typeof FORM_FIELD_ERROR_EVENT_TYPE
  meta: Record<string, string | number | boolean | null>
}

/** Допустимые причины ошибки поля (без значений ввода) */
const FIELD_ERROR_REASONS = new Set(['empty', 'phone', 'email', 'other'])

// ============================================
// СТРОКИ
// ============================================

/** Схлопнуть пробелы/переводы строк и обрезать */
export function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

/** Убрать query-строки из URL внутри текста (приватность: не тащим params в ошибки) */
export function stripQueryStrings(text: string): string {
  return text.replace(/\?[^\s)'"`]+/g, '')
}

/** Источник ошибки: только путь (без origin и query) */
export function sanitizeErrorSource(value: unknown): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return null
  let path = raw
  try {
    const withoutQuery = raw.split('?')[0]?.split('#')[0] || ''
    if (/^https?:\/\//i.test(withoutQuery)) {
      path = new URL(withoutQuery).pathname
    } else {
      path = withoutQuery
    }
  } catch {
    path = raw.split('?')[0] || raw
  }
  return path ? path.slice(0, 200) : null
}

/** Целое в диапазоне или null */
function toIntOrNull(value: unknown, min: number, max: number): number | null {
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.min(max, Math.max(min, Math.round(n)))
}

// ============================================
// КЛИКИ
// ============================================

/** Ячейки тепловой карты: нормализуем к сетке 5%, суммируем дубли, ограничиваем */
export function sanitizeClickBuckets(raw: unknown, limit = UX_REQUEST_MAX_ITEMS): ClickBucketRow[] {
  if (!Array.isArray(raw)) return []
  const merged = new Map<string, ClickBucketRow>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const clicks = toIntOrNull(rec.clicks ?? rec.n, 0, 100000)
    if (!clicks) continue
    const rawX = Number(rec.x)
    const rawY = Number(rec.y ?? rec.yPct)
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) continue
    const x = normalizeClickBucket(rawX)
    const y = normalizeClickBucket(rawY)
    const key = `${x}:${y}`
    const existing = merged.get(key)
    if (existing) existing.clicks += clicks
    else merged.set(key, { x, y, clicks })
    if (merged.size >= limit) break
  }
  return [...merged.values()]
}

/** Цели кликов: подпись элемента (≤ 40 символов) + счётчик */
export function sanitizeClickTargets(raw: unknown, limit = UX_MAX_CLICK_TARGETS): ClickTargetRow[] {
  if (!Array.isArray(raw)) return []
  const merged = new Map<string, ClickTargetRow>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const label = cleanText(rec.label, UX_TARGET_MAX_LEN)
    const clicks = toIntOrNull(rec.clicks ?? rec.n, 0, 100000)
    if (!label || !clicks) continue
    const existing = merged.get(label)
    if (existing) existing.clicks += clicks
    else merged.set(label, { label, clicks })
    if (merged.size >= limit) break
  }
  return [...merged.values()].sort((a, b) => b.clicks - a.clicks).slice(0, limit)
}

// ============================================
// ОРИЕНТИРЫ СТРАНИЦЫ (КАРТА СКРОЛЛА)
// ============================================

/** Секции-ориентиры: позиция в % от прокручиваемой высоты, сортировка сверху вниз */
export function sanitizeLandmarks(raw: unknown, limit = UX_MAX_LANDMARKS): LandmarkRow[] {
  if (!Array.isArray(raw)) return []
  const out: LandmarkRow[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const label = cleanText(rec.label, 80)
    const top = toIntOrNull(rec.top, 0, 100)
    if (!label || top === null) continue
    const id = cleanText(rec.id, 40) || `s${top}`
    const key = `${label}|${top}`
    if (seen.has(key)) continue
    seen.add(key)
    // Вторая шкала (документ) — необязательна: старые схемы без неё работают как раньше
    const rawDocTop = rec.docTop ?? rec.doc_top
    const docTop = rawDocTop === undefined || rawDocTop === null || rawDocTop === ''
      ? null
      : toIntOrNull(rawDocTop, 0, 100)
    out.push(docTop === null ? { id, label, top } : { id, label, top, docTop })
    if (out.length >= limit) break
  }
  return out.sort((a, b) => a.top - b.top)
}

// ============================================
// RAGE / DEAD CLICKS
// ============================================

/** События проблемных кликов: только rage_click / dead_click, meta — короткие подписи */
export function sanitizeUxEvents(raw: unknown, limit = UX_MAX_UX_EVENTS): UxEventRow[] {
  if (!Array.isArray(raw)) return []
  const out: UxEventRow[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const type: UxEventRow['type'] | null =
      rec.type === RAGE_CLICK_EVENT_TYPE
        ? RAGE_CLICK_EVENT_TYPE
        : rec.type === DEAD_CLICK_EVENT_TYPE
          ? DEAD_CLICK_EVENT_TYPE
          : null
    if (!type) continue
    const meta: UxEventRow['meta'] = {}
    const target = cleanText(rec.target, UX_TARGET_MAX_LEN)
    if (target) meta.target = target
    const tag = cleanText(rec.tag, 24)
    if (tag) meta.tag = tag
    const area = cleanText(rec.area, 40)
    if (area) meta.area = area
    const count = toIntOrNull(rec.count, 1, 50)
    if (count !== null) meta.count = count
    out.push({ type, meta })
    if (out.length >= limit) break
  }
  return out
}

// ============================================
// ПОЛЯ ФОРМ
// ============================================

/** Нормализация подписи формы — как в form_open/form_submit */
export function normalizeFormSource(value: unknown): string {
  return cleanText(value, 80) || 'Форма на сайте'
}

/** События полей формы: только имя поля и причина (значения ввода не собираем) */
export function sanitizeFieldEvents(raw: unknown, limit = UX_MAX_FIELD_EVENTS): FieldEventRow[] {
  if (!Array.isArray(raw)) return []
  const out: FieldEventRow[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const isError = rec.type === 'error' || rec.type === FORM_FIELD_ERROR_EVENT_TYPE
    const isFocus = rec.type === 'focus' || rec.type === FORM_FIELD_FOCUS_EVENT_TYPE
    if (!isError && !isFocus) continue
    const field = cleanText(rec.field, 40)
    if (!field) continue
    const meta: FieldEventRow['meta'] = {
      source: normalizeFormSource(rec.source),
      field
    }
    if (isError) {
      const reason = cleanText(rec.reason, 20)
      meta.reason = FIELD_ERROR_REASONS.has(reason) ? reason : 'other'
    }
    out.push({
      type: isError ? FORM_FIELD_ERROR_EVENT_TYPE : FORM_FIELD_FOCUS_EVENT_TYPE,
      meta
    })
    if (out.length >= limit) break
  }
  return out
}

// ============================================
// ОШИБКИ КЛИЕНТА
// ============================================

/** Отпечаток ошибки: сообщение + источник + строка/колонка + путь страницы */
export function clientErrorFingerprint(parts: {
  message: string
  source: string | null
  line: number | null
  col: number | null
  path: string
}): string {
  const raw = [parts.message, parts.source || '', parts.line ?? '', parts.col ?? '', parts.path].join('|')
  return createHash('sha1').update(raw).digest('hex')
}

/** Ошибки клиента: чистка текста, fingerprint, лимит на запрос */
export function sanitizeClientErrors(
  raw: unknown,
  path: string,
  limit = UX_MAX_ERRORS,
  nowIso: string = new Date().toISOString()
): ClientErrorRow[] {
  if (!Array.isArray(raw)) return []
  const out: ClientErrorRow[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const message = cleanText(stripQueryStrings(String(rec.message ?? '')), UX_ERROR_MESSAGE_MAX_LEN)
    if (!message) continue
    const source = sanitizeErrorSource(rec.source)
    const line = toIntOrNull(rec.line, 0, 10_000_000)
    const col = toIntOrNull(rec.col, 0, 10_000_000)
    const stackRaw = typeof rec.stack === 'string' ? stripQueryStrings(rec.stack) : ''
    const stack = stackRaw ? stackRaw.slice(0, UX_ERROR_STACK_MAX_LEN) : null
    const fingerprint = clientErrorFingerprint({ message, source, line, col, path })
    if (seen.has(fingerprint)) continue
    seen.add(fingerprint)
    out.push({ fingerprint, message, source, line, col, stack, path, createdAt: nowIso })
    if (out.length >= limit) break
  }
  return out
}
