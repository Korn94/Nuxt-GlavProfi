// server/services/analytics/queries.ts
/**
 * 🔎 Сквозная таблица поисковых запросов по всему сайту (Яндекс.Вебмастер):
 * клики/показы/CTR/позиция + число страниц, на которых запрос показывается.
 *
 * Один запрос на нескольких страницах — признак каннибализации
 * (страницы конкурируют друг с другом в выдаче).
 */
import type {
  AnalyticsQueriesResponse,
  AnalyticsQueryAggregateRow,
  AnalyticsQueryTopPage,
} from '../../../shared/types/analytics'
import { WINDOW_DAYS, ctrPct } from './common'
import {
  loadLastYandexDate,
  loadYandexQueryAggregates,
  loadYandexQueryPages,
  loadYandexQueryTotals,
} from './yandex'

/** Сколько страниц показываем в колонке «Где показывается» */
const TOP_PAGES_PER_QUERY = 5

export interface QueriesOptions {
  /** Сколько запросов вернуть (топ по показам), 1..500 */
  limit?: number
}

/** Собрать таблицу запросов за период */
export async function buildQueries(
  days: number,
  options: QueriesOptions = {}
): Promise<AnalyticsQueriesResponse> {
  const raw = Number(options.limit)
  const limit = Number.isFinite(raw) ? Math.min(500, Math.max(1, Math.round(raw))) : 200

  const [aggregates, totals, lastYandexDate] = await Promise.all([
    loadYandexQueryAggregates(days, limit),
    loadYandexQueryTotals(days),
    loadLastYandexDate(days),
  ])

  const pagesByQuery = await loadYandexQueryPages(days, aggregates.map(row => row.query))

  const rows: AnalyticsQueryAggregateRow[] = aggregates.map((row) => {
    const pages = pagesByQuery.get(row.query) ?? []
    const topPages: AnalyticsQueryTopPage[] = pages.slice(0, TOP_PAGES_PER_QUERY).map(page => ({
      path: page.path,
      clicks: page.clicks,
      impressions: page.impressions,
      position: page.position,
    }))

    return {
      query: row.query,
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: ctrPct(row.clicks, row.impressions),
      position: row.position,
      days: row.days,
      pages: row.pages,
      cannibalized: row.pages > 1,
      topPages,
    }
  })

  return {
    days,
    windowDays: WINDOW_DAYS,
    lastYandexDate,
    rows,
    totals: {
      queries: totals.queries,
      clicks: totals.clicks,
      impressions: totals.impressions,
      ctr: ctrPct(totals.clicks, totals.impressions),
      position: totals.position,
      cannibalized: rows.filter(row => row.cannibalized).length,
    },
  }
}
