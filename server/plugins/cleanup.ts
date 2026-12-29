// server/plugins/cleanup.ts
import { defineNitroPlugin } from 'nitropack/runtime/plugin'
import { cleanupOldSessions } from '../utils/sessions'
import { cleanupOldReadNotifications } from '../services/notifications/service'
import { cleanupOldBoardLog } from '../services/boards/log'

/**
 * Плагин для автоматической очистки старых сессий из базы данных
 * 
 * ✅ РЕФАКТОРИНГ: устранён костыль для корректировки онлайна.
 * - Убраны MySQL-блокировки GET_LOCK()/RELEASE_LOCK() (спам "Блокировка не получена"
 *   при нескольких инстансах) — cleanup больше не координируется через блокировки.
 * - Убраны таймеры "закрытия висячих offline-сессий" (15 мин) и "очистки зомби-сессий"
 *   (5 мин). Корректный онлайн теперь вычисляется в getOnlineUsers() по lastActivity.
 * - Осталась только легитимная гигиена таблицы user_sessions: удаление старых записей.
 */
export default defineNitroPlugin(() => {
  console.log('[CleanupPlugin] Initializing cleanup plugin...')

  // ============================================
  // Полная дневная очистка (раз в сутки)
  // ============================================
  async function dailyCleanup() {
    const deletedCount = await cleanupOldSessions(30)
    console.log(`[CleanupPlugin] ✅ Дневная очистка завершена: удалено ${deletedCount} старых сессий`)

    // Гигиена центра уведомлений: прочитанные старше срока хранения
    // (непрочитанные не трогаем — их нельзя «потерять»)
    try {
      const deletedNotifications = await cleanupOldReadNotifications()
      console.log(
        `[CleanupPlugin] 🔔 Очистка уведомлений: удалено ${deletedNotifications} прочитанных уведомлений`
      )
    } catch (err) {
      console.error('[CleanupPlugin] ❌ Ошибка очистки уведомлений:', err)
    }

    // Гигиена журнала изменений досок: записи старше срока хранения
    try {
      const deletedBoardLog = await cleanupOldBoardLog()
      console.log(
        `[CleanupPlugin] 🕘 Очистка журнала досок: удалено ${deletedBoardLog} старых записей`
      )
    } catch (err) {
      console.error('[CleanupPlugin] ❌ Ошибка очистки журнала досок:', err)
    }

    return deletedCount
  }

  // Первичный запуск через 5 секунд после старта
  setTimeout(() => {
    dailyCleanup().catch(err =>
      console.error('[CleanupPlugin] ❌ Ошибка dailyCleanup:', err)
    )
  }, 5000)

  // Каждые 24 часа — гигиена таблицы сессий
  setInterval(() => {
    dailyCleanup().catch(err =>
      console.error('[CleanupPlugin] ❌ Ошибка dailyCleanup:', err)
    )
  }, 24 * 60 * 60 * 1000)

  console.log('[CleanupPlugin] ✅ Cleanup plugin initialized')
  console.log('[CleanupPlugin] 📋 Расписание:')
  console.log('[CleanupPlugin]   - Очистка старых сессий: при старте + каждые 24 часа')
})
