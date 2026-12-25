// shared/utils/behavior.ts
/**
 * Чистые правила и хелперы раздела «Поведение» (/cabinet/analytics → «Поведение»).
 * Единый источник для сервера (агрегаты) и клиента (трекер кликов; тесты).
 */

import type { BehaviorClickCell, BehaviorScrollReachPoint } from '../types/behavior'

/** Вовлечённый визит: активное время ≥ 15 с */
export const ENGAGED_MIN_SECONDS = 15
/** Вовлечённый визит: ≥ 2 просмотренных страниц */
export const ENGAGED_MIN_PAGES = 2

/** Вовлечён ли визит (та же логика продублирована в SQL на сервере) */
export function isEngagedVisit(visit: {
  activeSeconds: number
  pagesCount: number
  converted: boolean
}): boolean {
  return (
    visit.converted ||
    visit.activeSeconds >= ENGAGED_MIN_SECONDS ||
    visit.pagesCount >= ENGAGED_MIN_PAGES
  )
}

/** Шаг сетки тепловой карты кликов, % документа */
export const CLICK_GRID_PCT = 5

/** Привести координату клика (%) к ячейке сетки 5%: 0..100 кратно 5 */
export function normalizeClickBucket(pct: number): number {
  const n = Number.isFinite(pct) ? pct : 0
  return Math.min(100, Math.max(0, Math.round(n / CLICK_GRID_PCT) * CLICK_GRID_PCT))
}

/** Уровни достижения скролла для кривой (5, 10, … 100) */
export function scrollReachLevels(step = 5): number[] {
  const levels: number[] = []
  for (let pct = step; pct <= 100; pct += step) levels.push(pct)
  return levels
}

/**
 * Кривая достижения скролла по массиву максимумов (maxScrollPct каждого просмотра).
 * Возвращает накопленную долю просмотров (%), дошедших до уровня.
 */
export function buildScrollReach(maxScrollList: number[], step = 5): BehaviorScrollReachPoint[] {
  const total = maxScrollList.length
  return scrollReachLevels(step).map((pct) => {
    if (!total) return { pct, share: 0 }
    const reached = maxScrollList.reduce((sum, value) => sum + (value >= pct ? 1 : 0), 0)
    return { pct, share: Math.round((reached / total) * 1000) / 10 }
  })
}

/**
 * Слить ячейки тепловой карты (например, из БД) в нормализованную сетку:
 * координаты уже кратны CLICK_GRID_PCT, пустые значения отбрасываются.
 */
export function normalizeClickCells(
  cells: Array<{ x: number; y: number; clicks: number }>
): BehaviorClickCell[] {
  const merged = new Map<string, BehaviorClickCell>()
  for (const cell of cells) {
    const clicks = Math.round(Number(cell.clicks) || 0)
    if (clicks <= 0) continue
    const x = normalizeClickBucket(Number(cell.x))
    const y = normalizeClickBucket(Number(cell.y))
    const key = `${x}:${y}`
    const existing = merged.get(key)
    if (existing) existing.clicks += clicks
    else merged.set(key, { x, y, clicks })
  }
  return [...merged.values()].sort((a, b) => b.clicks - a.clicks)
}

/** Подпись устройства для фильтров (как в sessions.deviceType) */
export const BEHAVIOR_DEVICE_LABELS: Record<string, string> = {
  desktop: 'Компьютеры',
  mobile: 'Смартфоны',
  tablet: 'Планшеты',
  unknown: 'Другие'
}

/** Допустимые значения фильтра device в API «Поведение» */
export function normalizeBehaviorDevice(value: unknown): string | null {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (raw === 'desktop' || raw === 'mobile' || raw === 'tablet') return raw
  return null
}

// ============================================
// ПУТИ ПОЛЬЗОВАТЕЛЕЙ (Sankey): АЦИКЛИЧНЫЙ ГРАФ
// ============================================

/** Связь графа путей (совместима с BehaviorFlowLink) */
export interface FlowLinkLike {
  from: string
  to: string
  sessions: number
}

/** Результат разрыва циклов в графе путей */
export interface FlowCycleBreakResult<T extends FlowLinkLike> {
  /** Связи, образующие DAG (отсортированы по визитам по убыванию) */
  links: T[]
  /** Сколько связей отброшено: обратные переходы, замыкающие цикл */
  droppedLinks: number
  /** Визитов в отброшенных связях */
  droppedSessions: number
}

/**
 * Сделать граф путей ацикличным: ECharts Sankey принимает только DAG.
 *
 * В реальной навигации переходы взаимны (`/` ↔ `/prices/…`), а схлопывание
 * редких страниц в «прочие» даёт петли `страница → прочие → страница`.
 * Жадно (по убыванию визитов) оставляем связи, не замыкающие цикл:
 * сильнейшее направление перехода остаётся на схеме, слабое отбрасывается
 * (полные данные остаются в таблице «Топ переходов»).
 *
 * Self-loops и связи без визитов просто отбрасываются (в счётчик не входят).
 */
export function breakFlowCycles<T extends FlowLinkLike>(links: T[]): FlowCycleBreakResult<T> {
  // Принятые связи: from → набор to (для проверки достижимости)
  const adj = new Map<string, Set<string>>()

  const reaches = (start: string, target: string): boolean => {
    if (start === target) return true
    const seen = new Set<string>([start])
    const stack: string[] = [start]
    while (stack.length) {
      const node = stack.pop()!
      for (const next of adj.get(node) || []) {
        if (next === target) return true
        if (!seen.has(next)) {
          seen.add(next)
          stack.push(next)
        }
      }
    }
    return false
  }

  const sorted = [...(links || [])].sort(
    (a, b) => (Number(b.sessions) || 0) - (Number(a.sessions) || 0)
  )

  const accepted: T[] = []
  let droppedLinks = 0
  let droppedSessions = 0

  for (const link of sorted) {
    const sessions = Number(link.sessions) || 0
    if (!link.from || !link.to || link.from === link.to || sessions <= 0) continue
    // Добавление связи from → to замкнёт цикл, если из to уже достижим from
    if (reaches(link.to, link.from)) {
      droppedLinks += 1
      droppedSessions += sessions
      continue
    }
    accepted.push(link)
    let set = adj.get(link.from)
    if (!set) {
      set = new Set<string>()
      adj.set(link.from, set)
    }
    set.add(link.to)
  }

  return { links: accepted, droppedLinks, droppedSessions }
}

