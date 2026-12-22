// app/utils/adminDashboardFormat.ts
// Форматтеры для карточек главной страницы администратора (авто-импорт Nuxt из app/utils)

/** 1 234 567 ₽ (знак минус — типографский «−») */
export function dashMoney(value: unknown): string {
  const n = Number(value) || 0
  const abs = Math.abs(n).toLocaleString('ru-RU', {
    style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 0
  })
  return n < 0 ? `−${abs}` : abs
}

/** Компактная сумма для подписей графиков: 1,2 млн / 350 тыс */
export function dashMoneyShort(value: unknown): string {
  const n = Number(value) || 0
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000).toLocaleString('ru-RU')} тыс`
  return `${sign}${Math.round(abs).toLocaleString('ru-RU')}`
}

/** 12.03, 14:30 */
export function dashDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** 12.03.2026 */
export function dashDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Склонение: dashPlural(5, ['день', 'дня', 'дней']) → «дней» */
export function dashPlural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return forms[2]
  if (last > 1 && last < 5) return forms[1]
  if (last === 1) return forms[0]
  return forms[2]
}

/** «Март 2026» из 'YYYY-MM' */
export function dashMonthLabel(ym: string, short = false): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y!, (m || 1) - 1, 1)
  return d.toLocaleDateString('ru-RU', short ? { month: 'short' } : { month: 'long', year: 'numeric' })
}

/** Изменение к прошлому периоду, %. null — сравнивать не с чем */
export function dashDelta(current: number, previous: number): number | null {
  if (!previous) return null
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10
}

/** Знаковая сумма: +220 000 ₽ / −120 000 ₽ / 0 ₽ */
export function dashSignedMoney(value: unknown): string {
  const n = Number(value) || 0
  const abs = dashMoney(Math.abs(n))
  if (n > 0) return `+${abs}`
  if (n < 0) return `−${abs}`
  return abs
}

/** Знаковое число с единицей: dashSignedNumber(28.2, '%') → «+28,2%», dashSignedNumber(2.1, ' п.п.') → «+2,1 п.п.» */
export function dashSignedNumber(value: number, suffix = ''): string {
  const rounded = Math.round(value * 10) / 10
  const text = Math.abs(rounded).toLocaleString('ru-RU', { maximumFractionDigits: 1 })
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : ''
  return `${sign}${text}${suffix}`
}

/** Диапазон дат: «01.11.2026 — 30.11.2026»; compact — «01.11 — 30.11.2026» (если год один) */
export function dashDateRange(start: string, end: string, compact = false): string {
  if (!start || !end) return '—'
  const fmt = (v: string, withYear: boolean) => {
    const [y, m, d] = v.split('-')
    if (!y || !m || !d) return v
    return withYear ? `${d}.${m}.${y}` : `${d}.${m}`
  }
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  if (compact && sameYear) return `${fmt(start, false)} — ${fmt(end, true)}`
  return `${fmt(start, true)} — ${fmt(end, true)}`
}
