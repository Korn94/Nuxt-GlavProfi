// server/api/search-analytics/auto.post.ts
/**
 * 🤖 POST /api/search-analytics/auto  { enabled: boolean }
 *
 * Включить/выключить автосбор. При включении сразу делаем первый проход,
 * не дожидаясь расписания cron.
 *
 * ⚠️ Только admin (server/middleware/auth.ts → '/api/search-analytics').
 */
import { createError, defineEventHandler, readBody } from 'h3'
import { getYandexConfig } from '../../services/yandexWebmaster/client'
import { runAutoCollect } from '../../services/yandexWebmaster/auto'
import { SETTING_AUTO_ENABLED, SETTING_AUTO_MESSAGE, setSetting } from '../../services/yandexWebmaster/settings'

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null)
  if (typeof body?.enabled !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Передайте enabled: true | false' })
  }

  if (body.enabled && !getYandexConfig()) {
    throw createError({ statusCode: 400, statusMessage: 'Интеграция с Яндекс Вебмастером не настроена' })
  }

  await setSetting(SETTING_AUTO_ENABLED, body.enabled ? '1' : '0')

  if (!body.enabled) {
    await setSetting(SETTING_AUTO_MESSAGE, 'Автосбор выключен')
    return { enabled: false, message: 'Автосбор выключен' }
  }

  const { message } = await runAutoCollect()
  return { enabled: true, message }
})
