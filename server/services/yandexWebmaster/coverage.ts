// server/services/yandexWebmaster/coverage.ts
/**
 * 📅 Покрытие данных: какие дни по каким страницам уже сохранены / ждут ответа Яндекса,
 * и сколько запросов (страница × день) осталось в суточной квоте.
 */
import { and, eq, gte, sql } from 'drizzle-orm'
import { db } from '../../db'
import { analyticsYaPageDays, analyticsYaQueries, analyticsYaTasks } from '../../db/schema'
import type { AnalyticsQuota } from '../../../shared/types/analytics'
import { DAILY_QUOTA, mskDate, windowStartDate, parseMskDateTime } from './dates'
import { fetchAvailableDates, type YandexWebmasterConfig } from './client'
import { SETTING_QUOTA_REMAINING, getSetting } from './settings'

export interface PageCoverage {
  covered: Set<string>
  pending: Set<string>
  rows: number
  clicks: number
  impressions: number
  /** Ошибка последней выгрузки страницы (если последняя — неуспешная) */
  lastError: string | null
  /** Время (мс) последней неуспешной выгрузки — чтобы автосбор не долбил сломанную страницу */
  lastFailedAt: number | null
}

function emptyCoverage(): PageCoverage {
  return {
    covered: new Set(),
    pending: new Set(),
    rows: 0,
    clicks: 0,
    impressions: 0,
    lastError: null,
    lastFailedAt: null,
  }
}

/** Покрытие по всем страницам (или по одной, если передан path) */
export async function loadCoverage(onlyPath?: string): Promise<Map<string, PageCoverage>> {
  const map = new Map<string, PageCoverage>()
  const get = (path: string) => {
    let item = map.get(path)
    if (!item) {
      item = emptyCoverage()
      map.set(path, item)
    }
    return item
  }

  const start = windowStartDate()
  const pathFilter = <T>(column: T) => (onlyPath ? eq(column as any, onlyPath) : undefined)

  const [days, sums, tasks] = await Promise.all([
    db
      .select({ path: analyticsYaPageDays.path, date: analyticsYaPageDays.date })
      .from(analyticsYaPageDays)
      .where(and(gte(analyticsYaPageDays.date, start), pathFilter(analyticsYaPageDays.path))),
    db
      .select({
        path: analyticsYaQueries.path,
        rows: sql<number>`COUNT(*)`,
        clicks: sql<number>`COALESCE(SUM(${analyticsYaQueries.clicks}), 0)`,
        impressions: sql<number>`COALESCE(SUM(${analyticsYaQueries.impressions}), 0)`,
      })
      .from(analyticsYaQueries)
      .where(and(gte(analyticsYaQueries.date, start), pathFilter(analyticsYaQueries.path)))
      .groupBy(analyticsYaQueries.path),
    db
      .select()
      .from(analyticsYaTasks)
      .where(pathFilter(analyticsYaTasks.path))
      .orderBy(analyticsYaTasks.createdAt),
  ])

  for (const row of days) get(row.path).covered.add(row.date)

  for (const row of sums) {
    const item = get(row.path)
    item.rows = Number(row.rows)
    item.clicks = Number(row.clicks)
    item.impressions = Number(row.impressions)
  }

  // tasks отсортированы по возрастанию — последняя запись по пути перезапишет предыдущие
  for (const task of tasks) {
    const item = get(task.path)
    if (task.status === 'in_progress') {
      try {
        for (const date of JSON.parse(task.dates) as string[]) item.pending.add(date)
      } catch {
        // повреждённый JSON — задача всё равно не даст данных
      }
    }
    if (task.status === 'failed') {
      item.lastError = task.error || 'Выгрузка не удалась'
      item.lastFailedAt = parseMskDateTime(task.finishedAt || task.createdAt)
    } else if (task.status === 'success') {
      item.lastError = null
      item.lastFailedAt = null
    }
  }

  return map
}

/** Дни окна, которые Яндекс уже отдаёт, но у нас их нет и они не в работе */
export function missingDates(coverage: PageCoverage | undefined, available: string[]): string[] {
  const start = windowStartDate()
  const today = mskDate()
  return available
    .filter(date => date >= start && date < today)
    .filter(date => !coverage?.covered.has(date) && !coverage?.pending.has(date))
    .sort()
}

// ── Доступные даты Яндекса (кэш 10 минут) ─────────────────────────────

let datesCache: { at: number; dates: string[] } | null = null
const DATES_TTL_MS = 10 * 60 * 1000

export async function getAvailableDates(
  config: YandexWebmasterConfig,
  force = false
): Promise<string[]> {
  if (!force && datesCache && Date.now() - datesCache.at < DATES_TTL_MS) return datesCache.dates
  const dates = [...new Set(await fetchAvailableDates(config))].sort()
  datesCache = { at: Date.now(), dates }
  return dates
}

export function resetAvailableDatesCache(): void {
  datesCache = null
}

// ── Суточная квота ────────────────────────────────────────────────────

/** Остаток квоты на сегодня: min(локальный расчёт, последний остаток из ответа Яндекса) */
export async function getQuota(): Promise<AnalyticsQuota> {
  const todayStart = `${mskDate()} 00:00:00`

  const [row] = await db
    .select({ used: sql<number>`COALESCE(SUM(${analyticsYaTasks.daysCount}), 0)` })
    .from(analyticsYaTasks)
    .where(gte(analyticsYaTasks.createdAt, todayStart))

  const used = Number(row?.used ?? 0)
  let remaining = Math.max(0, DAILY_QUOTA - used)

  const saved = await getSetting(SETTING_QUOTA_REMAINING)
  if (saved) {
    const [date, value] = saved.split('|')
    if (date === mskDate() && Number.isFinite(Number(value))) {
      remaining = Math.min(remaining, Math.max(0, Number(value)))
    }
  }

  return { limit: DAILY_QUOTA, used: DAILY_QUOTA - remaining, remaining }
}
