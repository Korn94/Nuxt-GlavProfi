// server/api/search-analytics/behavior/page.get.ts
/**
 * 🔎 GET /api/search-analytics/behavior/page?path=/…&days=30&device=desktop
 *
 * Поведение одной страницы: тепловая карта кликов (сетка 5% + топ элементов),
 * карта скролла (кривая достижения + секции-ориентиры), проблемные клики,
 * ошибки клиента, поля форм и поле отвала.
 *
 * Параметры:
 *  - path — путь страницы (обязателен);
 *  - days — период 1..90 (по умолчанию 30);
 *  - device — desktop | mobile | tablet (иначе все устройства);
 *  - excludeStaff — исключать визиты сотрудников (по умолчанию да).
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { createError, defineEventHandler, getQuery, setHeader } from 'h3'
import type { BehaviorPageResponse } from '../../../../shared/types/behavior'
import { normalizeDays, parseExcludeStaff } from '../../../services/analytics/common'
import { loadBehaviorPage } from '../../../services/analytics/behavior'

export default defineEventHandler(async (event): Promise<BehaviorPageResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')
  const query = getQuery(event)

  const rawPath = Array.isArray(query.path) ? query.path[0] : query.path
  const path = String(rawPath ?? '').trim()
  if (!path.startsWith('/') || path.length > 255) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите путь страницы' })
  }

  return loadBehaviorPage(path, normalizeDays(query.days), {
    device: query.device,
    excludeStaff: parseExcludeStaff(query.excludeStaff)
  })
})
