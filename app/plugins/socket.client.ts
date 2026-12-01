// plugins/socket.client.ts
/**
 * Nuxt Plugin для автоматического управления Socket.IO подключением
 *
 * Архитектура:
 * - Инициализация сервиса ТОЛЬКО на клиенте
 * - ⚡ Сервис грузится ЛЕНИВО (`await import()`), и только если в куке есть токен:
 *   раньше статический импорт `services/socket.service` тянул socket.io-client
 *   (~17 КБ gzip) в стартовый граф КАЖДОЙ публичной страницы, включая анонимных
 *   посетителей, которым сокет не нужен вовсе (см. замер: чанк с socket.io
 *   попадал в <link rel="modulepreload> на /prices/otdelochnye-raboty).
 * - Автоматическое подключение при загрузке страницы (если токен уже есть)
 * - Подключение при логине вызывается из auth store
 * - Автоматическое отключение при выходе
 * - Корректная очистка при закрытии страницы
 */

import { defineNuxtPlugin, useCookie } from 'nuxt/app'
import { computed, watch, nextTick } from 'vue'
import { useSocketStore } from 'stores/socket'

/** Тип самого сервиса — из модуля, который грузим динамически. */
type SocketService = (typeof import('services/socket.service'))['socketService']

export default defineNuxtPlugin(() => {
  // ⛔ Работаем только на клиенте
  if (!process.client) {
    return
  }

  const socketStore = useSocketStore()

  // ============================================
  // ✅ 0. Ленивая загрузка сервиса (один раз на вкладку)
  // ============================================
  /**
   * `service` — уже загруженный синглтон сервиса (`null`, пока модуль не нужен).
   * `handlersBound` — обработчики событий вешаются ОДИН раз, сразу после
   * загрузки модуля и ДО `connect()`, иначе первые `connect`/`disconnect`
   * не долетят до стора.
   */
  let service: SocketService | null = null
  let handlersBound = false

  const loadService = async (): Promise<SocketService> => {
    if (!service) {
      const module = await import('services/socket.service')
      service = module.socketService
    }

    // Локальная константа: сужает тип до `SocketService` для замыканий ниже
    const loaded = service

    if (!handlersBound) {
      handlersBound = true
      loaded.on('connect', () => {
        socketStore.isConnected = true
        socketStore.error = null
        console.log('[SocketPlugin] 🟢 Сокет подключён')
      })
      loaded.on('disconnect', (reason: string) => {
        socketStore.isConnected = false
        console.log(`[SocketPlugin] 🔴 Сокет отключён: ${reason}`)
      })
    }

    return loaded
  }

  // ============================================
  // ✅ 1. Безопасное извлечение JWT из куки
  // ============================================
  /**
   * Вычисляемое значение: чистый JWT из куки (поддержка старого и нового формата)
   * Кэшируется автоматически благодаря computed
   */
  const jwtToken = computed(() => {
    const rawCookie = useCookie('auth_token').value
    if (!rawCookie) return null
    try {
      const parsed = JSON.parse(rawCookie)
      return parsed.token || null
    } catch {
      return rawCookie.length > 20 ? rawCookie : null
    }
  })

  // ============================================
  // ✅ 2. Подключение при загрузке страницы (если токен уже был)
  // ============================================
  // Проверяем наличие токена сразу при инициализации плагина
  // Это нужно для случаев перезагрузки страницы, когда пользователь уже авторизован
  ;(async () => {
    await nextTick()
    const token = jwtToken.value

    if (!token) {
      // ⚡ Анонимный посетитель: модуль сокета не грузим вообще
      return
    }

    console.log('[SocketPlugin] 🔑 Токен найден при загрузке, подключаем сокет...')
    try {
      const socketService = await loadService()
      // ⚠️ Подписки стора должны быть навешены ДО connect(): сервис грузится
      // асинхронно, и без ожидания первое событие `connect` стор бы пропустил.
      await socketStore.ensureEventHandlers()
      // Инициализируем с токеном и подключаемся
      socketService.init(token)
      socketService.connect(token)
    } catch (err) {
      console.error('[SocketPlugin] ❌ Ошибка подключения:', err)
      socketStore.error = 'Не удалось подключиться к серверу'
    }
  })()

  // ============================================
  // ✅ 3. Реактивное управление подключением
  // ============================================
  // Следим за изменениями токена для обработки выхода или перелогина
  watch(
    jwtToken,
    async (token, oldToken) => {
      // 📍 Токен исчез (выход)
      if (!token && oldToken) {
        // ⚡ `service === null` — сокет в этой вкладке ни разу не поднимался
        if (service) {
          console.log('[SocketPlugin] 🔓 Токен отсутствует, отключаем сокет...')
          service.disconnect()
        }
        // Сбрасываем состояние стора, чтобы UI сразу отреагировал
        socketStore.isConnected = false
        socketStore.userId = null
      }
      // 📍 Токен изменился (перелогин под другим пользователем)
      else if (token && oldToken && token !== oldToken) {
        console.log('[SocketPlugin] 🔄 Токен обновился, переподключаем сокет...')
        try {
          const socketService = await loadService()
          socketService.disconnect()
          // Небольшая задержка перед переподключением
          await new Promise(resolve => setTimeout(resolve, 100))
          await socketStore.ensureEventHandlers()
          socketService.connect(token)
        } catch (err) {
          console.error('[SocketPlugin] ❌ Ошибка переподключения:', err)
        }
      }
      // 🎯 При появлении токена (login) - НЕ подключаем, это делает auth store
      // Это предотвращает дублирование подключений
    }
  )

  // ============================================
  // ✅ 4. Обработчики 'connect' / 'disconnect'
  // ============================================
  // ⚠️ Регистрируются в `loadService()` — ПОСЛЕ загрузки модуля и ДО `connect()`,
  // иначе первое подключение не долетело бы до стора.
  //
  // ✅ P7: обработчик 'connect_error' здесь больше не регистрируется.
  // Владельцы ответственности:
  // - состояние (isConnected/error/reconnectAttempts) — stores/socket/index.ts;
  // - сброс авторизации при невалидном токене — services/helpers/socketAuthError.ts,
  //   который вызывается из services/socket.service.ts (единственная точка входа).
  // Раньше это было продублировано в трёх слоях (service/store/plugin).

  // ============================================
  // ✅ 5. Восстановление связи (сеть / возврат во вкладку)
  // ============================================
  // ✅ P6: socket.io-client прекращает попытки после reconnectionAttempts,
  // а при отклонении CONNECT middleware автореконнекта нет вообще.
  // Поэтому при появлении сети и возврате в активную вкладку инициируем подключение сами
  // (только если есть токен и сокет сейчас отключён).
  const resumeConnection = (reason: string) => {
    if (socketStore.isConnected || !jwtToken.value) return

    console.log(`[SocketPlugin] 🔄 ${reason} — инициируем подключение сокета...`)
    Promise.all([loadService(), socketStore.ensureEventHandlers()])
      .then(([socketService]) => socketService.connect())
      .catch(err => {
        console.error('[SocketPlugin] ❌ Ошибка восстановления соединения:', err)
      })
  }

  const handleOnline = () => resumeConnection('Сеть восстановлена')
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      resumeConnection('Вкладка активна')
    }
  }

  if (process.client) {
    window.addEventListener('online', handleOnline)
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  // ============================================
  // ✅ 6. Корректная очистка при закрытии/уходе со страницы
  // ============================================
  // ✅ P7: 'pagehide' добавлен, т.к. на мобильном Safari/iOS 'beforeunload'
  // не срабатывает (вкладка уходит в bfcache) и сессия оставалась «онлайн».
  // disconnect() идемпотентен: повторный вызов после beforeunload просто выходит.
  const handlePageExit = (eventName: string) => {
    // ⚡ `service === null` — на этой вкладке сокет не поднимался, отключать нечего
    if (!service) return
    console.log(`[SocketPlugin] 🧹 ${eventName}: отключаем сокет...`)
    service.disconnect()
  }

  const handleBeforeUnload = () => handlePageExit('beforeunload')
  const handlePageHide = () => handlePageExit('pagehide')

  if (process.client) {
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('pagehide', handlePageHide)
  }
})
