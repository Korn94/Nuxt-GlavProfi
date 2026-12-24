// shared/utils/objectDates.ts
/**
 * Даты объекта строительства: единый календарный день по московскому времени.
 *
 * Зачем: MySQL хранит даты объектов как `DATETIME` МСК-полночью
 * (`'2026-12-23 00:00:00'`), а mysql2 отдаёт JS `Date` → в JSON это
 * `'2026-12-22T21:00:00.000Z'`. Из-за этого:
 *  - `<input type="date">` в форме «Редактирование объекта» не понимает ISO
 *    и показывает пустое поле, хотя дата есть;
 *  - `String(value).slice(0, 10)` в списке объектов берёт UTC-день
 *    и показывает дату на день раньше, чем карточка объекта.
 *
 * `timeZone: 'Europe/Moscow'` указан явно (как в `stores/foremanDaily.ts` и
 * `shared/utils/priceDates.ts`): сервер (UTC) и браузер получают одинаковый
 * календарный день — нет расхождений и hydration mismatch.
 */

/** МСК — фиксированный UTC+3 (без перехода на летнее время). */
const MSK_OFFSET = '+03:00'

/** Календарный день по МСК в формате 'YYYY-MM-DD' (en-CA собирает именно его). */
const MOSCOW_DAY_KEY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Europe/Moscow'
})

/** Дата по МСК в формате 'ДД.ММ.ГГГГ'. */
const MOSCOW_DATE_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Europe/Moscow'
})

/**
 * Значение даты из БД/API → Date.
 * Поддерживает: `Date`, 'YYYY-MM-DD', MySQL DATETIME ('YYYY-MM-DD HH:mm:ss' —
 * трактуется как МСК, как в сессии БД), ISO ('...Z' / со смещением).
 * Пустое/невалидное значение → null.
 */
function parseDateValue(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value

  const raw = String(value).trim()
  if (!raw) return null

  let date: Date
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    // Чистая календарная дата (значение <input type="date"> / DATE-колонка)
    date = new Date(`${raw}T00:00:00${MSK_OFFSET}`)
  } else {
    // MySQL DATETIME без зоны ('YYYY-MM-DD HH:mm:ss' или 'YYYY-MM-DDTHH:mm:ss')
    const mysql = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/)
    date = mysql
      ? new Date(`${mysql[1]}-${mysql[2]}-${mysql[3]}T${mysql[4]}:${mysql[5]}:${mysql[6] || '00'}${MSK_OFFSET}`)
      // ISO с зоной ('2026-12-22T21:00:00.000Z')
      : new Date(raw)
  }

  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Календарный день по МСК: 'YYYY-MM-DD' — то, что ждёт `<input type="date">`.
 * Пусто/невалидно → ''.
 */
export function toMskDayKey(value: unknown): string {
  const date = parseDateValue(value)
  return date ? MOSCOW_DAY_KEY_FORMATTER.format(date) : ''
}

/** 'ДД.ММ.ГГГГ' по МСК; `fallback` — когда даты нет. */
export function formatMskDate(value: unknown, fallback = '—'): string {
  const date = parseDateValue(value)
  return date ? MOSCOW_DATE_FORMATTER.format(date) : fallback
}

/**
 * Timestamp МСК-полуночи календарного дня — для расчётов «дней в работе»,
 * «осталось N дней» и т.п. (разница между днями всегда кратна суткам).
 */
export function mskDayStart(value: unknown): number | null {
  const key = toMskDayKey(value)
  return key ? new Date(`${key}T00:00:00${MSK_OFFSET}`).getTime() : null
}

/**
 * Значение для записи в DATETIME: 'YYYY-MM-DD 00:00:00'.
 * Пусто/невалидно → null (в БД пишем NULL, а не пустую строку).
 */
export function toDbDateTime(value: unknown): string | null {
  const key = toMskDayKey(value)
  return key ? `${key} 00:00:00` : null
}
