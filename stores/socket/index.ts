// stores/socket/index.ts
/**
 * Socket Store - Управление состоянием подключения Socket.IO
 *
 * Архитектура:
 * - Хранит только реактивное состояние (isConnected, userId, error)
 * - Делегирует всю логику подключения в SocketService
 * - Предоставляет удобные обёртки для компонентов
 * - 🆕 Обрабатывает уведомления об изменении прав
 * - 🆕 Обрабатывает принудительное отключение
 *
 * ❌ Heartbeat удалён (P2.8) — дублирует Activity Tracking в SocketService
 * ❌ P7: удалены неиспользуемые actions connect()/disconnect() (жизненным циклом
 *    сокета управляют services/socket.service.ts, plugins/socket.client.ts и auth store)
 *    и legacy-очередь сообщений (queueMessage/sendQueuedMessages/clearMessageQueue).
 * ❌ P7: удалена дублирующая обработка невалидного токена — источник правды
 *    services/helpers/socketAuthError.ts, вызов из services/socket.service.ts.
 */

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { setSessionId } from 'services/helpers/sessionId'
import { useCookie } from 'nuxt/app'
import { useNotifications } from '~/composables/useNotifications'
import { useAuthStore } from 'stores/auth'

/**
 * ⚡ Ленивая загрузка сервиса сокета.
 *
 * ⚠️ Раньше здесь стоял статический `import { socketService } from
 * 'services/socket.service'`. Стор импортируется плагином
 * (app/plugins/socket.client.ts), плагин — часть entry-чанка, поэтому
 * socket.io-client попадал в СТАТИЧЕСКИЕ зависимости entry: Nuxt ставил на
 * него `<link rel="modulepreload">`, и ~17 КБ gzip грузились каждому
 * посетителю публичных страниц в приоритетном порядке — хотя сокет нужен
 * только авторизованным пользователям кабинета.
 *
 * Теперь модуль подтягивается по требованию: на анонимной странице прайса
 * чанк не запрашивается вообще.
 */
type SocketService = (typeof import('services/socket.service'))['socketService']

let socketServicePromise: Promise<SocketService> | null = null

function loadSocketService(): Promise<SocketService> {
  if (!socketServicePromise) {
    socketServicePromise = import('services/socket.service').then(module => module.socketService)
  }
  return socketServicePromise
}

/**
 * Генерация уникального идентификатора вкладки
 */
function generateTabId(): string {
  if (!process.client) return '' // На сервере вкладок не существует

  const STORAGE_KEY = 'socket_tab_id'
  const existing = sessionStorage.getItem(STORAGE_KEY)
  if (existing) return existing

  const newTabId = `tab_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
  sessionStorage.setItem(STORAGE_KEY, newTabId)
  if (import.meta.dev) {
    console.log('[SocketStore] 🆔 Сгенерирован новый ID вкладки:', newTabId)
  }
  return newTabId
}

export const useSocketStore = defineStore('socket', () => {
  // ============================================
  // STATE — все поля реактивны через ref()
  // ============================================
  const isConnected = ref(false)
  const isConnecting = ref(false)
  const userId = ref<number | null>(null)
  const error = ref<string | null>(null)
  const reconnectAttempts = ref(0)
  const maxReconnectAttempts = ref(5)
  const tabId = ref<string | null>(null)

  // ============================================
  // GETTERS
  // ============================================
  const connected = computed(() => isConnected.value)
  const hasError = computed(() => !!error.value)
  const isReconnecting = computed(() =>
    reconnectAttempts.value > 0 && reconnectAttempts.value < maxReconnectAttempts.value
  )

  // ============================================
  // ОБРАБОТЧИКИ СОБЫТИЙ SOCKETSERVICE
  // ============================================
  async function setupEventHandlers() {
    // ✅ P1: на сервере (SSR) подписки не нужны. socketService — module-level синглтон,
    // и каждый SSR-рендер добавлял в него новую пачку обработчиков без возможности удаления (утечка).
    if (!process.client) return

    // ⚠️ Composables вызываем ДО `await`: после него мы уже вне контекста
    // setup/Pinia, и `useNotifications()` может не найти Nuxt-инстанс.
    const notifications = useNotifications()
    const authStore = useAuthStore()

    // ⚡ Сам сервис (и socket.io-client) грузим по требованию — см. loadSocketService.
    // Подписки вешаются до `connect()`: плагин ждёт `ensureEventHandlers()`.
    const socketService = await loadSocketService()

    // ✅ ПОДКЛЮЧЕНИЕ
    socketService.on('connect', () => {
      if (import.meta.dev) {
        console.log('[SocketStore] ✅ Подключено к серверу')
        console.log('[SocketStore] 📡 Socket ID:', socketService.getSocketId())
        console.log('[SocketStore] 🚚 Транспорт:', socketService.getTransport())
      }
      isConnected.value = true
      isConnecting.value = false
      error.value = null
      reconnectAttempts.value = 0

      // ✅ Генерируем ID вкладки, но НЕ регистрируем — ждём session:initialized
      tabId.value = generateTabId()
      if (import.meta.dev) {
        console.log('[SocketStore] 🆔 Вкладка подготовлена:', tabId.value, '(регистрация после получения sessionId)')
      }
    })
    // ✅ ОШИБКА ПОДКЛЮЧЕНИЯ
    socketService.on('connect_error', (err: any) => {
      console.error('[SocketStore] ❌ Ошибка подключения:', err.message)
      isConnecting.value = false
      isConnected.value = false
      error.value = `Ошибка подключения: ${err.message}`

      // ✅ P7: здесь больше нет «legacy»-обработки невалидного токена
      // (сравнение английских строк 'Unauthorized'/'Invalid token'/'User not found'
      // и собственный редирект на /login с обходом authResetInProgress).
      // Единственный владелец сброса авторизации — services/helpers/socketAuthError.ts,
      // вызывающийся из services/socket.service.ts при connect_error.
      // reconnectAttempts тоже не инкрементируем: попытками управляет Manager
      // (событие 'reconnect_attempt' ниже), и раньше счётчик рос даже на
      // неисправимой auth-ошибке.
    })

    // ✅ ОТКЛЮЧЕНИЕ
    socketService.on('disconnect', (reason: string) => {
      if (import.meta.dev) {
        console.log('[SocketStore] 🔌 Отключено:', reason)
      }
      isConnected.value = false
      isConnecting.value = false
      userId.value = null
    })

    // ✅ ПОПЫТКА ПЕРЕПОДКЛЮЧЕНИЯ
    socketService.on('reconnect_attempt', (attempt: number) => {
      if (import.meta.dev) {
        console.log(`[SocketStore] 🔄 Попытка переподключения ${attempt}/${maxReconnectAttempts.value}`)
      }
      reconnectAttempts.value = attempt
    })

    // ✅ УСПЕШНОЕ ПЕРЕПОДКЛЮЧЕНИЕ
    socketService.on('reconnect', (attempt: number) => {
      if (import.meta.dev) {
        console.log(`[SocketStore] ✅ Переподключено после ${attempt} попыток`)
      }
      reconnectAttempts.value = 0
      error.value = null
    })

    // ✅ НЕУДАЧНОЕ ПЕРЕПОДКЛЮЧЕНИЕ
    socketService.on('reconnect_failed', () => {
      console.error('[SocketStore] ❌ Не удалось переподключиться после всех попыток')
      error.value = 'Не удалось подключиться к серверу'
      isConnected.value = false
      isConnecting.value = false
    })

    // ✅ ОШИБКА СЕРВЕРА
    socketService.on('error', (err: any) => {
      console.error('[SocketStore] ❌ Ошибка сервера:', err)
      error.value = err.message || 'Неизвестная ошибка сервера'
    })

    // ✅ ИНИЦИАЛИЗАЦИЯ СЕССИИ
    // ✅ P7: единственная точка записи cookie session_id на клиенте
    // (в SocketService.handleSessionInitialized запись убрана, чтобы не дублировать).
    socketService.on('session:initialized', (data: { sessionId: string; userId: number }) => {
      if (import.meta.dev) {
        console.log('[SocketStore] 🎫 Сессия инициализирована:', data.sessionId)
      }
      setSessionId(data.sessionId)
      userId.value = data.userId

      // ✅ ТЕПЕРЬ регистрируем вкладку — sessionId уже есть в cookie!
      if (tabId.value) {
        const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/'
        // ✅ P2: fire-and-forget — сервер не отвечает ack на 'tab:register'
        socketService.emitNoAck('tab:register', {
          tabId: tabId.value,
          currentPath,
          sessionId: data.sessionId  // Передаём sessionId явно для надёжности
        })
        if (import.meta.dev) {
          console.log('[SocketStore] 📌 Вкладка зарегистрирована:', tabId.value, 'на странице', currentPath)
        }
      }
    })

    // ============================================
    // 🆕 ОБРАБОТКА ИЗМЕНЕНИЯ ПРАВ
    // ============================================

    // Сервер уведомляет что права пользователя изменились
    socketService.on('permissions:changed', async (data: {
      reason: string
      changedPages: string[]
      requireRelogin: boolean
      timestamp: string
    }) => {
      if (import.meta.dev) {
        console.log('[SocketStore] 📣 Права изменены:', data)
      }

      // Показываем уведомление пользователю
      notifications.warning(
        data.reason,
        'Права доступа обновлены'
      )

      if (data.requireRelogin) {
        // Требуется повторный вход — разлогиниваем
        notifications.info('Необходимо войти в систему заново', 'Сессия завершена')
        setTimeout(() => {
          authStore.logout()
        }, 2000) // Даём время прочитать уведомление
      } else {
        // ⚠️ Именно reloadPermissions(), а не init(): у init() есть guard
        // (`user && pages && !isChecking` → return), из-за которого права
        // фактически не перезагружались, хотя уведомление об успехе показывалось.
        // При ошибке reloadPermissions() сам вызывает forceLogout().
        if (import.meta.dev) {
          console.log('[SocketStore] 🔄 Перезагрузка прав через /api/permissions...')
        }
        const reloaded = await authStore.reloadPermissions()
        if (reloaded) {
          notifications.success('Права обновлены', 'Изменения применены')
        }
      }
    })

    // ============================================
    // 🆕 ПРИНУДИТЕЛЬНОЕ ОТКЛЮЧЕНИЕ
    // ============================================

    // Сервер принудительно разрывает соединение
    socketService.on('force:disconnect', (data: {
      reason: string
      timestamp: string
    }) => {
      console.error('[SocketStore] 🔌 Принудительное отключение:', data.reason)

      // Показываем уведомление
      notifications.error(
        data.reason,
        'Сессия завершена администратором'
      )

      // Очищаем состояние
      useCookie('auth_token').value = null
      useCookie('session_id').value = null

      // Разрываем соединение
      socketService.disconnect()

      // Перенаправляем на логин через 2 секунды (чтобы пользователь успел прочитать)
      setTimeout(() => {
        if (process.client) {
          window.location.href = '/login'
        }
      }, 2000)
    })

    // ============================================
    // 🆕 ПОДТВЕРЖДЕНИЕ ПРОВЕРКИ ПРАВ
    // ============================================

    socketService.on('permissions:check:ack', (data: {
      timestamp: string
      message: string
    }) => {
      if (import.meta.dev) {
        console.log('[SocketStore] ✅ Подтверждение проверки прав:', data.message)
      }
    })
  }

  // ============================================
  // ACTIONS — Подписки на доски
  // ============================================

  // ⚠️ Загрузка сервиса асинхронная: ошибку чанка гасим в console (иначе —
  // unhandled rejection, например при 404 на устаревший хэш после деплоя).
  function subscribeToBoard(boardId: number) {
    if (import.meta.dev) {
      console.log(`[SocketStore] 🔔 Подписка на доску ${boardId}`)
    }
    void loadSocketService()
      .then(socketService => socketService.subscribeToBoard(boardId))
      .catch(error => console.error('[SocketStore] ❌ Не удалось подписаться на доску:', error))
  }

  function unsubscribeFromBoard(boardId: number) {
    if (import.meta.dev) {
      console.log(`[SocketStore] 📴 Отписка от доски ${boardId}`)
    }
    void loadSocketService()
      .then(socketService => socketService.unsubscribeFromBoard(boardId))
      .catch(error => console.error('[SocketStore] ❌ Не удалось отписаться от доски:', error))
  }

  function unsubscribeFromAll() {
    if (import.meta.dev) {
      console.log('[SocketStore] 📴 Отписка от всех досок')
    }
    void loadSocketService()
      .then(socketService => socketService.unsubscribeFromAll())
      .catch(error => console.error('[SocketStore] ❌ Не удалось отписаться от всех досок:', error))
  }

  // ============================================
  // ACTIONS — Утилиты
  // ============================================

  function clearState() {
    if (import.meta.dev) {
      console.log('[SocketStore] 🧹 Очистка состояния')
    }
    isConnected.value = false
    isConnecting.value = false
    userId.value = null
    error.value = null
    reconnectAttempts.value = 0
  }

  // ============================================
  // ИНИЦИАЛИЗАЦИЯ ОБРАБОТЧИКОВ
  // ============================================

  /**
   * Гарантирует, что подписки стора навешены.
   *
   * ⚠️ Сервис сокета грузится асинхронно, поэтому `connect()` обязан выполняться
   * ПОСЛЕ подписки — иначе первое `connect` / `session:initialized` стор не увидит.
   *
   * ⚡ Вызывается ЛЕНИВО, из точек входа, которые реально поднимают сокет:
   * см. `app/plugins/socket.client.ts` (токен в куке при загрузке, перелогин,
   * восстановление связи) и `stores/auth → connectSocket()` (вход без
   * перезагрузки). Обе ждут этот промис перед `connect()`.
   *
   * ⛔ Автозапуск при создании стора убран намеренно: стор создаётся плагином
   * на КАЖДОЙ странице (включая анонимные), и автоинициализация тянула
   * `import('services/socket.service')` (socket.io-client + buffer, ~24.8 КБ gzip)
   * сразу после гидратации даже тем, кому сокет не нужен вовсе.
   */
  let handlersPromise: Promise<void> | null = null

  function ensureEventHandlers(): Promise<void> {
    if (!handlersPromise) handlersPromise = setupEventHandlers()
    return handlersPromise
  }

  // ============================================
  // RETURN
  // ============================================

  return {
    // State
    isConnected,
    isConnecting,
    userId,
    error,
    reconnectAttempts,
    maxReconnectAttempts,
    tabId,

    // Getters
    connected,
    hasError,
    isReconnecting,

    // Actions — Подписки
    subscribeToBoard,
    unsubscribeFromBoard,
    unsubscribeFromAll,

    // Actions — Утилиты
    clearState,
    generateTabId,

    // ⚡ Для плагина: дождаться навешивания подписок перед connect()
    ensureEventHandlers,
  }
})
