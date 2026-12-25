// server/api/search-analytics/queries.get.ts
/**
 * 🔎 GET /api/search-analytics/queries?days=30&limit=200
 *
 * Сквозная таблица поисковых запросов по всему сайту (из выгрузок Яндекса):
 * клики, показы, CTR, позиция, число дней и страниц, топ-страниц по запросу.
 * Запрос на нескольких страницах помечается как каннибализация.
 *
 * Параметры:
 *  - days — период в днях, 1..90 (по умолчанию 30);
 *  - limit — сколько запросов вернуть (топ по показам), 1..500 (по умолчанию 200).
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { defineEventHandler, getQuery, setHeader } from 'h3'
import type { AnalyticsQueriesResponse } from '../../../shared/types/analytics'
import { normalizeDays } from '../../services/analytics/common'
import { buildQueries } from '../../services/analytics/queries'

export default defineEventHandler(async (event): Promise<AnalyticsQueriesResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')

  const query = getQuery(event)
  return buildQueries(normalizeDays(query.days), { limit: Number(query.limit) || undefined })
})
