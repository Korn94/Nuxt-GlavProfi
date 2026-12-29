// stores/userNotifications.ts
/**
 * 🔔 Store центра уведомлений кабинета (колокольчик + /cabinet/notifications).
 *
 * Один общий стейт на приложение:
 * - счётчики непрочитанных (`unread`) — для бейджа колокольчика и вкладок категорий;
 * - лента уведомлений (`items`, `total`) — для страницы /cabinet/notifications;
 * - подписка на socket-событие `notification:new` (мгновенное обновление бейджа).
 *
 * ⚠️ Не путать с `stores/notifications.ts` — это тост-уведомления (всплывашки).
 *
 * API: /api/notifications (см. server/api/notifications/*), доступ — только свои данные.
 */
import { defineStore } from 'pinia'
import { socketService } from 'services/socket.service'
import { useApi } from '~/composables/useApi'
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from 'shared/constants/notifications'
import type {
  NotificationDto,
  NotificationListResponse,
  NotificationReadAllResponse,
  NotificationReadResponse,
  NotificationUnreadCounts
} from 'shared/types/notifications'

/** Событие сокета о новом уведомлении (см. server/services/notifications/emit.ts) */
const NOTIFICATION_SOCKET_EVENT = 'notification:new'

/** Размер страницы ленты (совпадает с дефолтом сервера) */
const PAGE_SIZE = 30

interface UserNotificationsState {
  /** Счётчики непрочитанных: всего и по категориям */
  unread: NotificationUnreadCounts
  /** Загруженная часть ленты */
  items: NotificationDto[]
  /** Всего уведомлений в текущем фильтре (для «Показать ещё») */
  total: number
  /** Активная категория-фильтр; null — все уведомления */
  activeCategory: NotificationCategory | null
  /** Первичная загрузка ленты */
  isLoading: boolean
  /** Догрузка следующей страницы */
  isLoadingMore: boolean
  /** Текст ошибки загрузки ленты */
  error: string | null
  /** Флаг активной socket-подписки */
  isSubscribed: boolean
}

/** Пустые счётчики (все категории = 0) */
function emptyUnreadCounts(): NotificationUnreadCounts {
  const byCategory = {} as Record<NotificationCategory, number>
  for (const category of NOTIFICATION_CATEGORIES) byCategory[category] = 0
  return { all: 0, byCategory }
}

/** Обработчик socket-события (модульная ссылка — чтобы off снимал только свой) */
let notificationHandler: ((payload: { item?: NotificationDto }) => void) | null = null

/**
 * ID уже обработанных socket-событий (защита от повторного счёта непрочитанных
 * при повторной доставке события). Ограничен по размеру — храним последние 500.
 */
const seenNotificationIds = new Set<number>()

function markNotificationSeen(id: number): boolean {
  if (seenNotificationIds.has(id)) return false
  seenNotificationIds.add(id)
  if (seenNotificationIds.size > 500) {
    const oldest = seenNotificationIds.values().next().value
    if (oldest !== undefined) seenNotificationIds.delete(oldest)
  }
  return true
}

export const useUserNotificationsStore = defineStore('userNotifications', {
  // ============================================
  // STATE
  // ============================================
  state: (): UserNotificationsState => ({
    unread: emptyUnreadCounts(),
    items: [],
    total: 0,
    activeCategory: null,
    isLoading: false,
    isLoadingMore: false,
    error: null,
    isSubscribed: false
  }),

  // ============================================
  // GETTERS
  // ============================================
  getters: {
    /** Общее число непрочитанных (для бейджа колокольчика) */
    unreadTotal: (state): number => state.unread.all,

    /** Есть ли ещё уведомления для догрузки */
    hasMore: (state): boolean => state.items.length < state.total
  },

  // ============================================
  // ACTIONS
  // ============================================
  actions: {
    /** Счётчики непрочитанных (лёгкий запрос — используется и для поллинга) */
    async fetchUnreadCounts() {
      const api = useApi()
      const counts = await api.get<NotificationUnreadCounts>('/api/notifications/unread-count')
      this.unread = counts
      return counts
    },

    /**
     * Загрузить ленту с начала (первая страница) для категории.
     * @param category null — все уведомления, undefined — оставить текущую категорию
     */
    async fetchList(category?: NotificationCategory | null) {
      const target = category === undefined ? this.activeCategory : category
      this.activeCategory = target
      this.isLoading = true
      this.error = null

      try {
        const api = useApi()
        const query: Record<string, string | number> = { limit: PAGE_SIZE, offset: 0 }
        if (target) query.category = target

        const response = await api.get<NotificationListResponse>('/api/notifications', { query })
        this.items = response.items
        this.total = response.total
        this.unread = response.unread
        return response
      } catch (error: any) {
        this.error = error?.data?.statusMessage || error?.message || 'Не удалось загрузить уведомления'
        console.error('[UserNotificationsStore] ❌ Ошибка загрузки ленты:', error)
        return null
      } finally {
        this.isLoading = false
      }
    },

    /** Догрузить следующую страницу ленты */
    async loadMore() {
      if (this.isLoading || this.isLoadingMore || !this.hasMore) return null

      this.isLoadingMore = true
      try {
        const api = useApi()
        const query: Record<string, string | number> = {
          limit: PAGE_SIZE,
          offset: this.items.length
        }
        if (this.activeCategory) query.category = this.activeCategory

        const response = await api.get<NotificationListResponse>('/api/notifications', { query })

        // Защита от дублей, если серверная лента сдвинулась между запросами
        const known = new Set(this.items.map(item => item.id))
        this.items = [...this.items, ...response.items.filter(item => !known.has(item.id))]
        this.total = response.total
        this.unread = response.unread
        return response
      } catch (error: any) {
        this.error = error?.data?.statusMessage || error?.message || 'Не удалось загрузить уведомления'
        return null
      } finally {
        this.isLoadingMore = false
      }
    },

    /** Сменить категорию-фильтр и перезагрузить ленту */
    async setCategory(category: NotificationCategory | null) {
      if (this.activeCategory === category && this.items.length > 0) return null
      return this.fetchList(category)
    },

    /** Отметить уведомление прочитанным (клик по нему) */
    async markRead(id: number) {
      const api = useApi()
      const response = await api.post<NotificationReadResponse>(`/api/notifications/${id}/read`)

      // Обновляем запись в ленте (если она загружена)
      const index = this.items.findIndex(item => item.id === id)
      if (index >= 0 && response.item) this.items[index] = response.item
      this.unread = response.unread

      return response
    },

    /**
     * Прочитать все уведомления (или все в выбранной категории).
     * @param category null — все категории
     */
    async markAllRead(category: NotificationCategory | null = null) {
      const api = useApi()
      const body = category ? { category } : {}
      const response = await api.post<NotificationReadAllResponse>('/api/notifications/read-all', body)

      const readAt = new Date().toISOString()
      this.items = this.items.map(item => {
        if (item.readAt) return item
        if (category && item.category !== category) return item
        return { ...item, readAt }
      })
      this.unread = response.unread

      return response
    },

    /** Пришло новое уведомление (socket-событие): обновляем бейдж и ленту */
    pushNewNotification(item: NotificationDto | null | undefined) {
      if (!item || !item.id) return

      // Анти-спам склейка: сервер прислал ОБНОВЛЕНИЕ уже существующего уведомления
      // (тот же id, новый текст/время) — заменяем запись в ленте, счётчик не трогаем
      const existingIndex = this.items.findIndex(existing => existing.id === item.id)
      if (existingIndex >= 0) {
        this.items[existingIndex] = item
        return
      }

      // Повторная доставка того же события не должна дублировать счётчик
      if (!markNotificationSeen(item.id)) return

      // Счётчики: если уведомление ещё не прочитано — плюсуем
      if (!item.readAt) {
        this.unread.all += 1
        if (item.category in this.unread.byCategory) {
          this.unread.byCategory[item.category] += 1
        }
      }

      // Лента: добавляем, если подходит под текущий фильтр и ещё не загружено
      const matchesFilter = !this.activeCategory || item.category === this.activeCategory
      if (matchesFilter && !this.items.some(existing => existing.id === item.id)) {
        this.items = [item, ...this.items]
        this.total += 1
      }
    },

    /** Подписка на real-time события (новые уведомления) */
    subscribeToUpdates() {
      if (this.isSubscribed) return

      try {
        notificationHandler = (payload) => {
          this.pushNewNotification(payload?.item)
        }
        socketService.on(NOTIFICATION_SOCKET_EVENT, notificationHandler)
        this.isSubscribed = true
      } catch (error) {
        console.warn('[UserNotificationsStore] ⚠️ Не удалось подписаться на notification:new:', error)
      }
    },

    /** Отписка от real-time событий */
    unsubscribeFromUpdates() {
      if (!this.isSubscribed) return

      try {
        if (notificationHandler) {
          socketService.off(NOTIFICATION_SOCKET_EVENT, notificationHandler)
        }
        notificationHandler = null
      } finally {
        this.isSubscribed = false
      }
    }
  }
})
