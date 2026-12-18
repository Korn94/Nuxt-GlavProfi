// server/api/search-analytics/refresh.post.ts
/**
 * ▶️ POST /api/search-analytics/refresh  { path: '/prices/ofisy' }
 *
 * Запросить у Яндекса недостающие дни одной страницы: с последнего сохранённого дня
 * по вчера (но не глубже 90 дней), в пределах остатка суточной квоты.
 * Выгрузка офлайн — результат подтянет cron либо кнопка «Проверить выгрузки».
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { createError, defineEventHandler, readBody } from 'h3'
import { AnalyticsError, startPageExport } from '../../services/yandexWebmaster/tasks'

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null)
  const path = String(body?.path ?? '').trim()

  if (!path.startsWith('/') || path.length > 255) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите путь страницы, например /prices/ofisy' })
  }

  try {
    return await startPageExport(path, 'manual')
  } catch (error) {
    if (error instanceof AnalyticsError) {
      throw createError({ statusCode: error.statusCode, statusMessage: error.message })
    }
    throw error
  }
})
