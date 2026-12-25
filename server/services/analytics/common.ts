// server/services/analytics/common.ts
/**
 * 🧮 Общие хелперы сквозной аналитики (поиск Яндекса × поведение на сайте).
 *
 * Период считается по календарным дням МСК — так даты Яндекса (analytics_ya_queries.date,
 * 'YYYY-MM-DD') и даты онлайна (site_visitor_sessions.started_at, datetime в МСК)
 * попадают в одни и те же сутки при дневном сравнении.
 */
import { mskDate } from '../yandexWebmaster/dates'

/** Окно истории Яндекса, дней (совпадает с сервисом выгрузки) */
export const WINDOW_DAYS = 90

/** Период в днях: 1..90 (по умолчанию 30) */
export function normalizeDays(value: unknown, fallback = 30): number {
  // Пустая строка (`?days=`) и отсутствие параметра — берём значение по умолчанию
  if (value === null || value === undefined || value === '') return fallback
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(WINDOW_DAYS, Math.max(1, Math.round(n)))
}

/** Число из SQL-результата (без NaN) */
export const num = (value: unknown): number => {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

/** Округление до заданного числа знаков */
export function round(value: number, digits = 1): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Процент с одним знаком: part / total * 100 */
export function pct(part: number, total: number): number {
  return total > 0 ? round((part / total) * 100, 1) : 0
}

/** CTR в процентах с двумя знаками (как в /api/search-analytics/page) */
export function ctrPct(clicks: number, impressions: number): number {
  return impressions > 0 ? round((clicks / impressions) * 100, 2) : 0
}

/** Первый день периода ('YYYY-MM-DD' МСК), включая сегодня: days=1 → сегодня */
export function periodStartDate(days: number): string {
  return mskDate(-(days - 1))
}

/** Граница для datetime-колонок онлайна: 'YYYY-MM-DD 00:00:00' (МСК) */
export function periodBorder(days: number): string {
  return `${periodStartDate(days)} 00:00:00`
}

/** Последний день, доступный в Яндексе (вчера по МСК: сегодняшний отчёт ещё не готов) */
export function lastYandexDateCandidate(): string {
  return mskDate(-1)
}

/** Параметр excludeStaff: true по умолчанию, выключается явным 0/false/no */
export function parseExcludeStaff(value: unknown): boolean {
  const raw = Array.isArray(value) ? value[0] : value
  return !['0', 'false', 'no'].includes(String(raw ?? '').toLowerCase())
}

/** Путь страницы из query: только с ведущим слэшем, не длиннее 255 */
export function parsePathParam(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  const path = String(raw ?? '').trim()
  if (!path.startsWith('/') || path.length > 255) return null
  return path
}

/**
 * Грубый ориентир CTR (%) по средней позиции — для поиска «провалов» сниппета
 * в разделе «Возможности». Значения — практические ориентиры, не из API.
 */
export function expectedCtrForPosition(position: number): number {
  if (position <= 0) return 0
  if (position <= 1.5) return 25
  if (position <= 2.5) return 15
  if (position <= 3.5) return 10
  if (position <= 5) return 7
  if (position <= 10) return 4
  if (position <= 15) return 2
  return 1
}
