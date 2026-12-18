// server/services/yandexWebmaster/dates.ts
/**
 * 🕒 Даты по московскому времени (UTC+3, без перехода на летнее время).
 *
 * Суточный лимит Яндекса обнуляется в 00:00 МСК, а БД работает в сессии +03:00
 * (server/db/index.ts), поэтому все даты сервиса считаем в МСК.
 */

/** Окно истории, дней (сегодня включительно) */
export const WINDOW_DAYS = 90
/** Базовый суточный лимит Яндекса: 1 страница × 1 день = 1 запрос */
export const DAILY_QUOTA = 100

const MSK_OFFSET_MS = 3 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** Дата 'YYYY-MM-DD' по МСК со сдвигом в днях (0 — сегодня, -1 — вчера) */
export function mskDate(offsetDays = 0): string {
  return new Date(Date.now() + MSK_OFFSET_MS + offsetDays * DAY_MS).toISOString().slice(0, 10)
}

/** 'YYYY-MM-DD HH:mm:ss' по МСК (формат datetime-колонок в режиме string) */
export function mskDateTime(): string {
  return new Date(Date.now() + MSK_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ')
}

/** Первый день окна истории (сегодня минус 89 дней = всего 90 дней) */
export function windowStartDate(): string {
  return mskDate(-(WINDOW_DAYS - 1))
}

/** Момент времени из строки datetime по МСК */
export function parseMskDateTime(value: string): number {
  return new Date(`${value.replace(' ', 'T')}+03:00`).getTime()
}
