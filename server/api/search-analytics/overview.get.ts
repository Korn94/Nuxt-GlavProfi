// server/api/search-analytics/overview.get.ts
/**
 * 🔗 GET /api/search-analytics/overview?days=30&excludeStaff=1
 *
 * Сквозная таблица «SEO + поведение»: одна строка на страницу, объединяет
 * данные поиска Яндекса (показы/клики/CTR/позиция/запросы) и поведение на сайте
 * из /cabinet/online (просмотры, визиты-входы, органика Яндекса, время, скролл,
 * обращения/конверсия/отказы). Плюс сводные итоги и дневной ряд для графика.
 *
 * Параметры:
 *  - days — период в днях, 1..90 (по умолчанию 30);
 *  - path — одна страница (для детализации: строка + дневной ряд только по ней);
 *  - excludeStaff — исключать визиты сотрудников (по умолчанию да; 0 — показать).
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { defineEventHandler, getQuery, setHeader } from 'h3'
import type { AnalyticsOverviewResponse } from '../../../shared/types/analytics'
import { normalizeDays, parseExcludeStaff, parsePathParam } from '../../services/analytics/common'
import { buildOverview } from '../../services/analytics/overview'

export default defineEventHandler(async (event): Promise<AnalyticsOverviewResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')

  const query = getQuery(event)
  return buildOverview(normalizeDays(query.days), {
    path: parsePathParam(query.path) ?? undefined,
    excludeStaff: parseExcludeStaff(query.excludeStaff),
  })
})
