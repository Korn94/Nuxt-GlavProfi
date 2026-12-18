// server/api/search-analytics/page.get.ts
/**
 * 📈 GET /api/search-analytics/page?path=/prices/ofisy
 *
 * Аналитика одной страницы по сохранённым данным Яндекса (за окно 90 дней):
 * итоги, динамика по дням, топ запросов и регионы.
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { and, desc, eq, gte, sql } from 'drizzle-orm'
import { createError, defineEventHandler, getQuery, setHeader } from 'h3'
import { db } from '../../db'
import { analyticsYaQueries } from '../../db/schema'
import type { AnalyticsPageDetailsResponse } from '../../../shared/types/analytics'
import { windowStartDate } from '../../services/yandexWebmaster/dates'

const QUERIES_LIMIT = 500
const REGIONS_LIMIT = 20

/** Названия регионов из справочника Яндекса (только те, что используем в выгрузке) */
const REGION_LABELS: Record<string, string> = {
  '1': 'Москва и область',
  '10776': 'Рязанская область',
  '11': 'Рязань',
  '213': 'Москва',
}

export default defineEventHandler(async (event): Promise<AnalyticsPageDetailsResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')

  const path = String(getQuery(event).path ?? '').trim()
  if (!path.startsWith('/') || path.length > 255) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите путь страницы' })
  }

  const where = and(eq(analyticsYaQueries.path, path), gte(analyticsYaQueries.date, windowStartDate()))
  const impressions = sql<number>`SUM(${analyticsYaQueries.impressions})`
  const clicks = sql<number>`SUM(${analyticsYaQueries.clicks})`
  const weightedPosition = sql<number>`SUM(${analyticsYaQueries.position} * ${analyticsYaQueries.impressions}) / NULLIF(SUM(${analyticsYaQueries.impressions}), 0)`
  const plainPosition = sql<number>`AVG(${analyticsYaQueries.position})`

  const [daily, queries, regions, [totals]] = await Promise.all([
    db
      .select({
        day: analyticsYaQueries.date,
        clicks,
        impressions,
        position: weightedPosition,
        plain: plainPosition,
      })
      .from(analyticsYaQueries)
      .where(where)
      .groupBy(analyticsYaQueries.date)
      .orderBy(analyticsYaQueries.date),
    db
      .select({
        query: analyticsYaQueries.query,
        clicks,
        impressions,
        position: weightedPosition,
        plain: plainPosition,
        days: sql<number>`COUNT(DISTINCT ${analyticsYaQueries.date})`,
      })
      .from(analyticsYaQueries)
      .where(where)
      .groupBy(analyticsYaQueries.query)
      .orderBy(desc(clicks), desc(impressions))
      .limit(QUERIES_LIMIT),
    db
      .select({ region: analyticsYaQueries.region, clicks, impressions })
      .from(analyticsYaQueries)
      .where(where)
      .groupBy(analyticsYaQueries.region)
      .orderBy(desc(impressions))
      .limit(REGIONS_LIMIT),
    db
      .select({
        clicks,
        impressions,
        position: weightedPosition,
        plain: plainPosition,
        queries: sql<number>`COUNT(DISTINCT ${analyticsYaQueries.query})`,
        firstDate: sql<string | null>`MIN(${analyticsYaQueries.date})`,
        lastDate: sql<string | null>`MAX(${analyticsYaQueries.date})`,
      })
      .from(analyticsYaQueries)
      .where(where),
  ])

  const num = (value: unknown) => Number(value ?? 0) || 0
  const round = (value: number, digits = 1) => Number(value.toFixed(digits))
  const ctr = (c: number, i: number) => (i > 0 ? round((c / i) * 100, 2) : 0)
  // Если показов нет (все нули), позицию берём простым средним
  const position = (weighted: unknown, plain: unknown) => round(num(weighted) || num(plain))

  if (!num(totals?.queries)) {
    throw createError({ statusCode: 404, statusMessage: 'По этой странице данных ещё нет' })
  }

  return {
    path,
    firstDate: totals?.firstDate ?? null,
    lastDate: totals?.lastDate ?? null,
    totals: {
      clicks: num(totals?.clicks),
      impressions: num(totals?.impressions),
      ctr: ctr(num(totals?.clicks), num(totals?.impressions)),
      position: position(totals?.position, totals?.plain),
      queries: num(totals?.queries),
    },
    daily: daily.map(row => ({
      day: row.day,
      clicks: num(row.clicks),
      impressions: num(row.impressions),
      position: position(row.position, row.plain),
    })),
    queries: queries.map(row => ({
      query: row.query,
      clicks: num(row.clicks),
      impressions: num(row.impressions),
      ctr: ctr(num(row.clicks), num(row.impressions)),
      position: position(row.position, row.plain),
      days: num(row.days),
    })),
    regions: regions.map(row => ({
      region: row.region,
      label: REGION_LABELS[row.region] || row.region || 'Все регионы',
      clicks: num(row.clicks),
      impressions: num(row.impressions),
    })),
  }
})
