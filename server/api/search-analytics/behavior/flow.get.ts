// server/api/search-analytics/behavior/flow.get.ts
/**
 * 🔀 GET /api/search-analytics/behavior/flow?days=30&excludeStaff=1
 *
 * Пути пользователей: переходы страница → страница внутри визита (LEAD по
 * pageviews), частые маршруты и связи/узлы для Sankey-диаграммы
 * (вход на сайт → страницы → выход).
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { defineEventHandler, getQuery, setHeader } from 'h3'
import type { BehaviorFlowResponse } from '../../../../shared/types/behavior'
import { normalizeDays, parseExcludeStaff } from '../../../services/analytics/common'
import { loadBehaviorFlow } from '../../../services/analytics/behavior'

export default defineEventHandler(async (event): Promise<BehaviorFlowResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')
  const query = getQuery(event)
  return loadBehaviorFlow(normalizeDays(query.days), {
    excludeStaff: parseExcludeStaff(query.excludeStaff)
  })
})
