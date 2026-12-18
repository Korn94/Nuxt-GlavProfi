// server/api/search-analytics/check.post.ts
/**
 * 🔄 POST /api/search-analytics/check
 *
 * Проверить выгрузки «в процессе»: готовые скачать и сохранить в БД.
 * То же делает cron (каждые 10 минут) — кнопка нужна, чтобы не ждать.
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { createError, defineEventHandler } from 'h3'
import { getYandexConfig } from '../../services/yandexWebmaster/client'
import { processPendingTasks } from '../../services/yandexWebmaster/tasks'

export default defineEventHandler(async () => {
  const config = getYandexConfig()
  if (!config) {
    throw createError({ statusCode: 400, statusMessage: 'Интеграция с Яндекс Вебмастером не настроена' })
  }
  return processPendingTasks(config)
})
