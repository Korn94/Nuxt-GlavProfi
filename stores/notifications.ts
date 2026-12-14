// stores/notifications.ts
import { defineStore } from 'pinia'
import type { NotificationType, NotificationAction } from '~/types/notifications'

export interface Notification {
  id: string
  type: NotificationType
  title: string
  message: string
  duration?: number
  visible: boolean
  actions?: NotificationAction[]
}

/**
 * Таймеры авто-скрытия/удаления уведомлений.
 *
 * Храним ссылки, чтобы снимать их при ручном закрытии/очистке: раньше
 * setTimeout продолжал жить после remove(), а на SSR мог удерживать
 * Node-процесс после рендера.
 */
const timers = new Map<string, ReturnType<typeof setTimeout>>()

function clearNotificationTimer(id: string) {
  const timer = timers.get(id)
  if (timer !== undefined) {
    clearTimeout(timer)
    timers.delete(id)
  }
}

function setNotificationTimer(id: string, callback: () => void, delay: number) {
  clearNotificationTimer(id)
  const timer = setTimeout(() => {
    timers.delete(id)
    callback()
  }, delay)
  timers.set(id, timer)
}

export const useNotificationStore = defineStore('notifications', {
  state: () => ({
    notifications: [] as Notification[],
    maxVisible: 5,
  }),
  
  actions: {
    /**
     * Показать уведомление
     */
    show(notification: Omit<Notification, 'id' | 'visible'>) {
      const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
      
      const newNotification: Notification = {
        id,
        visible: true,
        ...notification,
      }
      
      // Добавляем уведомление в начало массива
      this.notifications.unshift(newNotification)
      
      // Ограничиваем количество видимых уведомлений
      if (this.notifications.length > this.maxVisible) {
        const overflow = this.notifications.slice(this.maxVisible)
        overflow.forEach(stale => this.remove(stale.id))
      }
      
      // Автоматическое удаление через время — только на клиенте
      // (на SSR таймер удерживал бы Node-процесс и всё равно не виден пользователю)
      const duration = notification.duration ?? 6000
      if (process.client && duration > 0) {
        setNotificationTimer(id, () => this.remove(id), duration)
      }
      
      return id
    },
    
    /**
     * Показать уведомление об успехе
     */
    success(message: string, title = 'Успех') {
      return this.show({
        type: 'success',
        title,
        message,
      })
    },
    
    /**
     * Показать уведомление об ошибке
     */
    error(message: string, title = 'Ошибка') {
      return this.show({
        type: 'error',
        title,
        message,
      })
    },
    
    /**
     * Показать предупреждение
     */
    warning(message: string, title = 'Внимание') {
      return this.show({
        type: 'warning',
        title,
        message,
      })
    },
    
    /**
     * Показать информационное уведомление
     */
    info(message: string, title = 'Информация') {
      return this.show({
        type: 'info',
        title,
        message,
      })
    },
    
    /**
     * Закрыть уведомление
     */
    close(id: string) {
      const notification = this.notifications.find(n => n.id === id)
      if (!notification) return

      notification.visible = false

      if (!process.client) {
        this.remove(id)
        return
      }

      setNotificationTimer(id, () => this.remove(id), 300)
    },
    
    /**
     * Удалить уведомление из состояния
     */
    remove(id: string) {
      clearNotificationTimer(id)
      this.notifications = this.notifications.filter(n => n.id !== id)
    },
    
    /**
     * Очистить все уведомления
     */
    clear() {
      const ids = new Set(this.notifications.map(n => n.id))
      ids.forEach(clearNotificationTimer)
      this.notifications.forEach(n => {
        n.visible = false
      })

      if (!process.client || ids.size === 0) {
        this.notifications = []
        return
      }

      // Удаляем только уведомления, существовавшие на момент вызова: новые,
      // показанные в течение 300 мс, не должны исчезнуть.
      setTimeout(() => {
        this.notifications = this.notifications.filter(n => !ids.has(n.id))
      }, 300)
    },
    
    /**
     * Обработка действия в уведомлении
     */
    handleAction(id: string, action: NotificationAction) {
      if (action.onClick) {
        action.onClick()
      }
      if (action.closeOnAction !== false) {
        this.close(id)
      }
    }
  }
})
