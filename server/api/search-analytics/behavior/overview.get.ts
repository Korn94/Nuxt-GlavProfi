// server/api/search-analytics/behavior/overview.get.ts
/**
 * 📈 GET /api/search-analytics/behavior/overview?days=30&excludeStaff=1
 *
 * Вкладка «Поведение» (/cabinet/analytics): сводка за период —
 * вовлечённость (engaged-визиты, время, глубина), доходимость скролла,
 * проблемные клики (rage/dead), ошибки клиента, топ страниц и каналов.
 *
 * Параметры: days (1..90, по умолчанию 30), excludeStaff (по умолчанию да).
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { defineEventHandler, getQuery, setHeader } from 'h3'
import type { BehaviorOverviewResponse } from '../../../../shared/types/behavior'
import { normalizeDays, parseExcludeStaff } from '../../../services/analytics/common'
import { loadBehaviorOverview } from '../../../services/analytics/behavior'

export default defineEventHandler(async (event): Promise<BehaviorOverviewResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')
  const query = getQuery(event)
  return loadBehaviorOverview(normalizeDays(query.days), {
    excludeStaff: parseExcludeStaff(query.excludeStaff)
  })
})
