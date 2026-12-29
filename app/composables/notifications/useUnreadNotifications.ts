// app/composables/notifications/useUnreadNotifications.ts
/**
 * 🔔 Счётчик непрочитанных уведомлений для колокольчика в сайдбаре.
 *
 * Что делает:
 * - подписывается на socket-событие `notification:new` (мгновенный бейдж);
 * - опрашивает GET /api/notifications/unread-count раз в минуту (страховка,
 *   если сокет недоступен/переподключается) — только при видимой вкладке;
 * - обновляет счётчик при возврате на вкладку и при появлении пользователя.
 *
 * Монтируется в Layout/Cabinet/Header (сайдбар живёт всё время работы в кабинете).
 */
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useUserNotificationsStore } from 'stores/userNotifications'
import { useAuthStore } from 'stores/auth'

/** Интервал страховочного опроса счётчика (мс) */
const POLL_INTERVAL_MS = 60_000

export function useUnreadNotifications() {
  const store = useUserNotificationsStore()
  const authStore = useAuthStore()

  let timer: ReturnType<typeof setInterval> | null = null
  let visibilityHandler: (() => void) | null = null
  let started = false

  /** Общее число непрочитанных (для бейджа) */
  const unreadTotal = computed(() => store.unreadTotal)

  /** Обновить счётчик (тихо: ошибка счётчика не критична для работы кабинета) */
  async function refresh() {
    if (!process.client) return
    if (!authStore.user?.id) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return

    try {
      await store.fetchUnreadCounts()
    } catch {
      // Игнорируем: следующий опрос / socket-событие обновят счётчик
    }
  }

  function start() {
    if (started || !process.client) return
    started = true

    store.subscribeToUpdates()
    refresh()

    timer = setInterval(refresh, POLL_INTERVAL_MS)

    visibilityHandler = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', visibilityHandler)
  }

  function stop() {
    if (!started) return
    started = false

    if (timer) {
      clearInterval(timer)
      timer = null
    }
    if (visibilityHandler) {
      document.removeEventListener('visibilitychange', visibilityHandler)
      visibilityHandler = null
    }
    store.unsubscribeFromUpdates()
    // Сайдбар размонтирован (выход из кабинета/смена пользователя) — чистим стейт,
    // чтобы другой пользователь в этой же вкладке не увидел чужие счётчики
    store.$reset()
  }

  // Пользователь мог ещё не загрузиться на момент монтирования (authStore.init)
  watch(
    () => authStore.user?.id,
    (id) => {
      if (id) refresh()
    }
  )

  onMounted(start)
  onUnmounted(stop)

  return { unreadTotal, refresh, start, stop }
}
