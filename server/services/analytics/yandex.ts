// server/services/analytics/yandex.ts
/**
 * 📊 Агрегаты поисковых данных Яндекса из БД (analytics_ya_*).
 *
 * Используются сквозной аналитикой: overview / queries / opportunities.
 * Взвешенная позиция считается как в /api/search-analytics/page:
 *   SUM(position * impressions) / SUM(impressions)
 * (при нулевых показах — простое среднее AVG(position)).
 */
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import { db } from '../../db'
import { analyticsYaPageDays, analyticsYaQueries } from '../../db/schema'
import { mskDate } from '../yandexWebmaster/dates'
import { num, periodStartDate, round } from './common'

const weightedPosition = sql<number>`SUM(${analyticsYaQueries.position} * ${analyticsYaQueries.impressions}) / NULLIF(SUM(${analyticsYaQueries.impressions}), 0)`
const plainPosition = sql<number>`AVG(${analyticsYaQueries.position})`

/** Окончание периода — сегодня по МСК (в данных Яндекса будущих дат не бывает) */
const todayDate = (): string => mskDate()

/** Агрегат Яндекса по одной странице за период */
export interface YandexPathAggregate {
  clicks: number
  impressions: number
  position: number
  queries: number
  /** Дней периода, по которым страница выгружалась (analytics_ya_page_days) */
  coveredDays: number
}

/** Агрегат Яндекса по дням */
export interface YandexDailyAggregate {
  day: string
  clicks: number
  impressions: number
  position: number
}

/** Позиция: взвешенная по показам, иначе простое среднее (как в /api/search-analytics/page) */
export function resolvePosition(weighted: unknown, plain: unknown): number {
  return round(num(weighted) || num(plain))
}

/** Агрегаты Яндекса по страницам за период (+ покрытие дней страницы) */
export async function loadYandexPathAggregates(
  days: number,
  path?: string
): Promise<Map<string, YandexPathAggregate>> {
  const from = periodStartDate(days)
  const to = todayDate()
  const pathFilter = path ? eq(analyticsYaQueries.path, path) : undefined
  const daysPathFilter = path ? eq(analyticsYaPageDays.path, path) : undefined

  const [queryRows, coveredRows] = await Promise.all([
    db
      .select({
        path: analyticsYaQueries.path,
        clicks: sql<number>`COALESCE(SUM(${analyticsYaQueries.clicks}), 0)`,
        impressions: sql<number>`COALESCE(SUM(${analyticsYaQueries.impressions}), 0)`,
        weighted: weightedPosition,
        plain: plainPosition,
        queries: sql<number>`COUNT(DISTINCT ${analyticsYaQueries.query})`,
      })
      .from(analyticsYaQueries)
      .where(and(gte(analyticsYaQueries.date, from), lte(analyticsYaQueries.date, to), pathFilter))
      .groupBy(analyticsYaQueries.path),
    db
      .select({
        path: analyticsYaPageDays.path,
        coveredDays: sql<number>`COUNT(DISTINCT ${analyticsYaPageDays.date})`,
      })
      .from(analyticsYaPageDays)
      .where(and(gte(analyticsYaPageDays.date, from), lte(analyticsYaPageDays.date, to), daysPathFilter))
      .groupBy(analyticsYaPageDays.path),
  ])

  const map = new Map<string, YandexPathAggregate>()
  for (const row of coveredRows) {
    map.set(row.path, { clicks: 0, impressions: 0, position: 0, queries: 0, coveredDays: num(row.coveredDays) })
  }
  for (const row of queryRows) {
    map.set(row.path, {
      clicks: num(row.clicks),
      impressions: num(row.impressions),
      position: resolvePosition(row.weighted, row.plain),
      queries: num(row.queries),
      coveredDays: map.get(row.path)?.coveredDays ?? 0,
    })
  }
  return map
}

/** Дневная динамика Яндекса (всего по сайту или по одной странице) */
export async function loadYandexDaily(
  days: number,
  path?: string
): Promise<Map<string, YandexDailyAggregate>> {
  const from = periodStartDate(days)
  const to = todayDate()
  const pathFilter = path ? eq(analyticsYaQueries.path, path) : undefined

  const rows = await db
    .select({
      day: analyticsYaQueries.date,
      clicks: sql<number>`COALESCE(SUM(${analyticsYaQueries.clicks}), 0)`,
      impressions: sql<number>`COALESCE(SUM(${analyticsYaQueries.impressions}), 0)`,
      weighted: weightedPosition,
      plain: plainPosition,
    })
    .from(analyticsYaQueries)
    .where(and(gte(analyticsYaQueries.date, from), lte(analyticsYaQueries.date, to), pathFilter))
    .groupBy(analyticsYaQueries.date)

  const map = new Map<string, YandexDailyAggregate>()
  for (const row of rows) {
    map.set(row.day, {
      day: row.day,
      clicks: num(row.clicks),
      impressions: num(row.impressions),
      position: resolvePosition(row.weighted, row.plain),
    })
  }
  return map
}

/** Агрегат Яндекса по поисковому запросу (сквозь все страницы) */
export interface YandexQueryAggregate {
  query: string
  clicks: number
  impressions: number
  position: number
  days: number
  pages: number
}

/** Строка «запрос × страница» (для колонки «где показывается» и каннибализации) */
export interface YandexQueryPageRow {
  query: string
  path: string
  clicks: number
  impressions: number
  position: number
}

/** Сравнение двух недель по странице (для поиска просадок трафика) */
export interface YandexPeriodCompareRow {
  path: string
  recentClicks: number
  prevClicks: number
  recentImpressions: number
  prevImpressions: number
}

/** Агрегаты Яндекса по запросам за период (сквозь все страницы) */
export async function loadYandexQueryAggregates(
  days: number,
  limit = 200
): Promise<YandexQueryAggregate[]> {
  const from = periodStartDate(days)
  const to = todayDate()

  const rows = await db
    .select({
      query: analyticsYaQueries.query,
      clicks: sql<number>`COALESCE(SUM(${analyticsYaQueries.clicks}), 0)`,
      impressions: sql<number>`COALESCE(SUM(${analyticsYaQueries.impressions}), 0)`,
      weighted: weightedPosition,
      plain: plainPosition,
      days: sql<number>`COUNT(DISTINCT ${analyticsYaQueries.date})`,
      pages: sql<number>`COUNT(DISTINCT ${analyticsYaQueries.path})`,
    })
    .from(analyticsYaQueries)
    .where(and(gte(analyticsYaQueries.date, from), lte(analyticsYaQueries.date, to)))
    .groupBy(analyticsYaQueries.query)
    .orderBy(desc(sql`SUM(${analyticsYaQueries.impressions})`))
    .limit(limit)

  return rows.map(row => ({
    query: row.query,
    clicks: num(row.clicks),
    impressions: num(row.impressions),
    position: resolvePosition(row.weighted, row.plain),
    days: num(row.days),
    pages: num(row.pages),
  }))
}

/** Итоги по всем запросам за период (без обрезки по limit) */
export async function loadYandexQueryTotals(
  days: number
): Promise<{ queries: number; clicks: number; impressions: number; position: number }> {
  const from = periodStartDate(days)
  const to = todayDate()

  const [row] = await db
    .select({
      queries: sql<number>`COUNT(DISTINCT ${analyticsYaQueries.query})`,
      clicks: sql<number>`COALESCE(SUM(${analyticsYaQueries.clicks}), 0)`,
      impressions: sql<number>`COALESCE(SUM(${analyticsYaQueries.impressions}), 0)`,
      weighted: weightedPosition,
      plain: plainPosition,
    })
    .from(analyticsYaQueries)
    .where(and(gte(analyticsYaQueries.date, from), lte(analyticsYaQueries.date, to)))

  return {
    queries: num(row?.queries),
    clicks: num(row?.clicks),
    impressions: num(row?.impressions),
    position: resolvePosition(row?.weighted, row?.plain),
  }
}

/** Разбивка «запрос × страница» для набора запросов (топ-страниц по показам) */
export async function loadYandexQueryPages(
  days: number,
  queries: string[]
): Promise<Map<string, YandexQueryPageRow[]>> {
  const map = new Map<string, YandexQueryPageRow[]>()
  if (!queries.length) return map

  const from = periodStartDate(days)
  const to = todayDate()

  const rows = await db
    .select({
      query: analyticsYaQueries.query,
      path: analyticsYaQueries.path,
      clicks: sql<number>`COALESCE(SUM(${analyticsYaQueries.clicks}), 0)`,
      impressions: sql<number>`COALESCE(SUM(${analyticsYaQueries.impressions}), 0)`,
      weighted: weightedPosition,
      plain: plainPosition,
    })
    .from(analyticsYaQueries)
    .where(and(
      gte(analyticsYaQueries.date, from),
      lte(analyticsYaQueries.date, to),
      inArray(analyticsYaQueries.query, queries)
    ))
    .groupBy(analyticsYaQueries.query, analyticsYaQueries.path)
    .orderBy(desc(sql`SUM(${analyticsYaQueries.impressions})`))

  for (const row of rows) {
    const item: YandexQueryPageRow = {
      query: row.query,
      path: row.path,
      clicks: num(row.clicks),
      impressions: num(row.impressions),
      position: resolvePosition(row.weighted, row.plain),
    }
    const list = map.get(row.query)
    if (list) list.push(item)
    else map.set(row.query, [item])
  }
  return map
}

/** Максимальная дата Яндекса в периоде (для подписи «данные по …») */
export async function loadLastYandexDate(days: number): Promise<string | null> {
  const from = periodStartDate(days)
  const [row] = await db
    .select({ last: sql<string | null>`MAX(${analyticsYaQueries.date})` })
    .from(analyticsYaQueries)
    .where(gte(analyticsYaQueries.date, from))
  return row?.last ?? null
}

/**
 * Сравнение двух недель (последние 7 дней против предыдущих 7) по страницам —
 * для поиска просадок кликов/показов. Последним полным днём считаем вчерашний:
 * сегодняшних данных в Яндексе ещё нет.
 */
export async function loadYandexPeriodCompare(daysRecent = 7): Promise<YandexPeriodCompareRow[]> {
  const recentFrom = mskDate(-daysRecent)     // 7 дней назад
  const recentTo = mskDate(-1)                 // вчера
  const prevFrom = mskDate(-(daysRecent * 2))  // 14 дней назад
  const prevTo = mskDate(-(daysRecent + 1))    // 8 дней назад

  const rows = await db
    .select({
      path: analyticsYaQueries.path,
      recentClicks: sql<number>`COALESCE(SUM(CASE WHEN ${analyticsYaQueries.date} >= ${recentFrom} THEN ${analyticsYaQueries.clicks} ELSE 0 END), 0)`,
      prevClicks: sql<number>`COALESCE(SUM(CASE WHEN ${analyticsYaQueries.date} <= ${prevTo} THEN ${analyticsYaQueries.clicks} ELSE 0 END), 0)`,
      recentImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${analyticsYaQueries.date} >= ${recentFrom} THEN ${analyticsYaQueries.impressions} ELSE 0 END), 0)`,
      prevImpressions: sql<number>`COALESCE(SUM(CASE WHEN ${analyticsYaQueries.date} <= ${prevTo} THEN ${analyticsYaQueries.impressions} ELSE 0 END), 0)`,
    })
    .from(analyticsYaQueries)
    .where(and(gte(analyticsYaQueries.date, prevFrom), lte(analyticsYaQueries.date, recentTo)))
    .groupBy(analyticsYaQueries.path)

  return rows.map(row => ({
    path: row.path,
    recentClicks: num(row.recentClicks),
    prevClicks: num(row.prevClicks),
    recentImpressions: num(row.recentImpressions),
    prevImpressions: num(row.prevImpressions),
  }))
}

