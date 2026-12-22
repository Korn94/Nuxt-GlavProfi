// app/utils/adminDashboardCompare.ts
// Сравнение финансовых показателей текущего периода с предыдущим
// Используется KPI-карточками со сравнением к прошлому периоду (KpiStrip.vue)
import type { DashFinance } from '~/types/adminDashboard'
import { dashDateRange, dashMoney, dashSignedMoney, dashSignedNumber } from './adminDashboardFormat'

/** Тон карточки KPI (цвет иконки/акцента) */
export type CompareTone = 'success' | 'danger' | 'warning' | 'info' | 'accent'

/** Тон изменения: good — хорошо, bad — плохо, flat — без изменений, neutral — без оценки */
export type CompareDeltaTone = 'good' | 'bad' | 'flat' | 'neutral'

/** Направление изменения: 1 — рост, -1 — падение, 0 — без изменений */
export type CompareDir = 1 | -1 | 0

export interface FinanceCompareRow {
  key: string
  label: string
  icon: string
  tone: CompareTone
  /** Текущее значение (отформатировано) */
  cur: string
  /** Прошлое значение (отформатировано) */
  prev: string
  /** Направление изменения; null — сравнить нельзя (нет данных) */
  dir: CompareDir | null
  /** Изменение в натуральных единицах: «+220 000 ₽» / «+2,1 п.п.». null — без изменений или нет базы */
  deltaAbs: string | null
  /** Изменение в процентах: «+28,2%». null — не считается (нулевая/отрицательная база) */
  deltaPct: string | null
  deltaTone: CompareDeltaTone
  /** Пояснение, когда сравнить нельзя */
  note: string | null
  /** Формула/расшифровка показателя */
  hint: string | null
  /** Полная расшифровка для всплывающей подсказки */
  tooltip: string
}

export interface FinanceComparePeriod {
  startDate: string
  endDate: string
  prevStartDate: string
  prevEndDate: string
}

export interface FinanceCompare {
  /** Текущий период: «01.12.2026 — 31.12.2026» */
  curRange: string
  /** Период сравнения: «01.11.2026 — 30.11.2026» */
  prevRange: string
  rows: FinanceCompareRow[]
}

interface MoneyRowCfg {
  key: string
  label: string
  icon: string
  tone: CompareTone
  cur: number
  prev: number
  /** Рост — это хорошо? (для расходов false) */
  good: boolean
  /** Не оценивать рост/падение (нейтральный цвет) */
  neutral?: boolean
  hint?: string
}

function buildMoneyRow(cfg: MoneyRowCfg, curRange: string, prevRange: string): FinanceCompareRow {
  const diff = cfg.cur - cfg.prev
  const dir: CompareDir = diff > 0 ? 1 : diff < 0 ? -1 : 0
  // % считаем только от положительной базы: рост «с нуля» и «из убытка» процентами не описывается
  const pct = dir !== 0 && cfg.prev > 0 ? Math.round((diff / cfg.prev) * 1000) / 10 : null
  const deltaTone: CompareDeltaTone = dir === 0
    ? 'flat'
    : cfg.neutral
      ? 'neutral'
      : (dir === 1) === cfg.good ? 'good' : 'bad'

  const change = dir === 0
    ? 'Без изменений.'
    : `Изменение: ${dashSignedMoney(diff)}${pct !== null ? ` (${dashSignedNumber(pct, '%')})` : ''}.`

  return {
    key: cfg.key,
    label: cfg.label,
    icon: cfg.icon,
    tone: cfg.tone,
    cur: dashMoney(cfg.cur),
    prev: dashMoney(cfg.prev),
    dir,
    deltaAbs: dir === 0 ? null : dashSignedMoney(diff),
    deltaPct: pct !== null ? dashSignedNumber(pct, '%') : null,
    deltaTone,
    note: null,
    hint: cfg.hint ?? null,
    tooltip: `${cfg.label} за ${curRange}: ${dashMoney(cfg.cur)}. За ${prevRange}: ${dashMoney(cfg.prev)}. ${change}`
  }
}

/** Маржа, %: прибыль / приходы. null — приходов нет, считать нечего */
function marginOf(comings: number, expenses: number): number | null {
  if (comings <= 0) return null
  return Math.round(((comings - expenses) / comings) * 1000) / 10
}

function buildMarginRow(prevMargin: number | null, curMargin: number | null, curRange: string, prevRange: string): FinanceCompareRow {
  const fmt = (m: number | null) => (m === null ? '—' : `${m.toLocaleString('ru-RU')}%`)
  const base: FinanceCompareRow = {
    key: 'margin',
    label: 'Маржа',
    icon: 'mdi:percent-outline',
    tone: 'info',
    cur: fmt(curMargin),
    prev: fmt(prevMargin),
    dir: null,
    deltaAbs: null,
    deltaPct: null,
    deltaTone: 'flat',
    note: null,
    hint: 'прибыль / приходы',
    tooltip: ''
  }

  if (prevMargin === null || curMargin === null) {
    const note = prevMargin === null && curMargin === null
      ? 'нет данных для сравнения'
      : prevMargin === null
        ? 'нет данных за прошлый период'
        : 'нет приходов в текущем периоде'
    return {
      ...base,
      note,
      tooltip: `Маржа за ${curRange}: ${fmt(curMargin)}. За ${prevRange}: ${fmt(prevMargin)}. ${note}.`
    }
  }

  const diff = Math.round((curMargin - prevMargin) * 10) / 10
  const dir: CompareDir = diff > 0 ? 1 : diff < 0 ? -1 : 0
  const deltaTone: CompareDeltaTone = dir === 0 ? 'flat' : dir === 1 ? 'good' : 'bad'
  const change = dir === 0 ? 'Без изменений.' : `Изменение: ${dashSignedNumber(diff, ' п.п.')}.`

  return {
    ...base,
    dir,
    deltaAbs: dir === 0 ? null : dashSignedNumber(diff, ' п.п.'),
    deltaTone,
    tooltip: `Маржа за ${curRange}: ${fmt(curMargin)}. За ${prevRange}: ${fmt(prevMargin)}. ${change}`
  }
}

/** Сравнение финансовых показателей за период и предыдущий период той же длины */
export function buildFinanceCompare(finance: DashFinance, period: FinanceComparePeriod): FinanceCompare {
  const f = finance
  const p = finance.prev
  const curRange = dashDateRange(period.startDate, period.endDate)
  const prevRange = dashDateRange(period.prevStartDate, period.prevEndDate)

  const curProfit = f.comings - f.expenses
  const prevProfit = p.comings - p.expenses

  const rows: FinanceCompareRow[] = [
    buildMoneyRow({
      key: 'in', label: 'Приходы', icon: 'mdi:trending-up', tone: 'success',
      cur: f.comings, prev: p.comings, good: true
    }, curRange, prevRange),
    buildMoneyRow({
      key: 'out', label: 'Расходы', icon: 'mdi:trending-down', tone: 'danger',
      cur: f.expenses, prev: p.expenses, good: false
    }, curRange, prevRange),
    buildMoneyRow({
      key: 'profit', label: 'Прибыль', icon: 'mdi:cash-check', tone: curProfit >= 0 ? 'accent' : 'danger',
      cur: curProfit, prev: prevProfit, good: true, hint: 'приходы − расходы'
    }, curRange, prevRange),
    buildMarginRow(marginOf(p.comings, p.expenses), marginOf(f.comings, f.expenses), curRange, prevRange),
    buildMoneyRow({
      key: 'pending', label: 'Работы к оплате', icon: 'mdi:clock-outline', tone: 'warning',
      cur: f.pendingWorks, prev: p.pendingWorks, good: false, neutral: true, hint: 'неоплаченные работы'
    }, curRange, prevRange)
  ]

  return { curRange, prevRange, rows }
}
