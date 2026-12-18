// server/plugins/analytics-yandex.ts
/**
 * ⏰ Cron раздела «Аналитика» (Яндекс Вебмастер).
 *
 * Два задания (время — МСК, как и суточный лимит Яндекса):
 *  1. каждые 10 минут — опрос выгрузок «в процессе»: готовые скачиваются и сохраняются
 *     (Яндекс формирует отчёт от 20 минут до 24 часов, поэтому ждём асинхронно);
 *  2. автосбор — в 00:15 (лимит только что обнулился) и затем каждые 3 часа:
 *     ставит выгрузки, только если автосбор включён кнопкой на странице. Когда все
 *     страницы собраны за 90 дней, тик ничего не делает и не тратит квоту.
 *
 * ⚠️ PM2 запускает один процесс (ecosystem.config.cjs, без cluster), поэтому задания не
 * дублируются. В dev (Nuxt hot reload) старые задания останавливаются при close.
 * Без токена в .env плагин ничего не планирует.
 */
import { defineNitroPlugin } from 'nitropack/runtime/plugin'
import cron from 'node-cron'
import { getYandexConfig } from '../services/yandexWebmaster/client'
import { processPendingTasks } from '../services/yandexWebmaster/tasks'
import { runAutoCollect } from '../services/yandexWebmaster/auto'

export default defineNitroPlugin((nitroApp) => {
  if (!getYandexConfig()) {
    console.log('[AnalyticsYandex] Токен/ID Яндекс Вебмастера не заданы — cron не запущен')
    return
  }

  const timezone = 'Europe/Moscow'

  const checkTask = cron.schedule(
    '*/10 * * * *',
    () => {
      processPendingTasks().catch(error => console.error('[AnalyticsYandex] ❌ Опрос выгрузок:', error))
    },
    { timezone, noOverlap: true }
  )

  const autoTask = cron.schedule(
    '15 0,3,6,9,12,15,18,21 * * *',
    () => {
      runAutoCollect().catch(error => console.error('[AnalyticsYandex] ❌ Автосбор:', error))
    },
    { timezone, noOverlap: true }
  )

  nitroApp.hooks.hook('close', async () => {
    await checkTask.destroy()
    await autoTask.destroy()
  })

  console.log('[AnalyticsYandex] ✅ Cron запущен: опрос выгрузок — каждые 10 мин, автосбор — каждые 3 ч (с 00:15 МСК)')
})
