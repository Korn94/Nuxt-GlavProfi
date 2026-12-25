// server/api/search-analytics/opportunities.get.ts
/**
 * 💡 GET /api/search-analytics/opportunities?days=30
 *
 * Список «возможностей» улучшения (по данным Яндекса × поведение на сайте):
 *  - low_ctr — много показов при низком CTR;
 *  - cannibalization — запрос ведёт на несколько страниц;
 *  - weak_behavior — клики есть, но поведение на странице слабое;
 *  - no_conversion — есть органика, но нет обращений;
 *  - traffic_drop — просадка кликов неделя к неделе.
 *
 * Параметры:
 *  - days — период в днях, 1..90 (по умолчанию 30);
 *  - excludeStaff — исключать визиты сотрудников (по умолчанию да).
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { defineEventHandler, getQuery, setHeader } from 'h3'
import type { AnalyticsOpportunitiesResponse } from '../../../shared/types/analytics'
import { normalizeDays, parseExcludeStaff } from '../../services/analytics/common'
import { buildOpportunities } from '../../services/analytics/opportunities'

export default defineEventHandler(async (event): Promise<AnalyticsOpportunitiesResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')

  const query = getQuery(event)
  return buildOpportunities(normalizeDays(query.days), {
    excludeStaff: parseExcludeStaff(query.excludeStaff),
  })
})
