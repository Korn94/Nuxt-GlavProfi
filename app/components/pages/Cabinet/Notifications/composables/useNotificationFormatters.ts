// app/components/pages/Cabinet/Notifications/composables/useNotificationFormatters.ts
/**
 * Форматирование ленты уведомлений: время, подписи и иконки категорий.
 *
 * Используется только при клиентском рендере списка (данные грузятся после
 * монтирования), поэтому относительное время («5 мин назад») не ломает SSR.
 */
import {
  NOTIFICATION_CATEGORY_META,
  NOTIFICATION_TYPE_META,
  type NotificationCategory
} from 'shared/constants/notifications'

const TIME_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit'
})

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})

function parseIso(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear()
  )
}

/** «только что» / «5 мин назад» / «14:20» / «вчера, 14:20» / «29.12.2026, 14:20» */
export function formatNotificationTime(iso: string | null | undefined): string {
  const date = parseIso(iso)
  if (!date) return ''

  const now = new Date()
  const diffMs = now.getTime() - date.getTime()

  if (diffMs >= 0 && diffMs < 60_000) return 'только что'
  if (diffMs >= 0 && diffMs < 60 * 60_000) {
    return `${Math.max(1, Math.floor(diffMs / 60_000))} мин назад`
  }

  if (isSameDay(date, now)) return TIME_FORMATTER.format(date)

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (isSameDay(date, yesterday)) return `вчера, ${TIME_FORMATTER.format(date)}`

  return DATE_TIME_FORMATTER.format(date)
}

/** Полная дата и время (для атрибута title у времени) */
export function formatNotificationDateTime(iso: string | null | undefined): string {
  const date = parseIso(iso)
  return date ? DATE_TIME_FORMATTER.format(date) : ''
}

/** Иконка категории (fallback — колокольчик) */
export function notificationCategoryIcon(category: NotificationCategory): string {
  return NOTIFICATION_CATEGORY_META[category]?.icon || 'mdi:bell-outline'
}

/** Подпись категории (fallback — «Уведомление») */
export function notificationCategoryLabel(category: NotificationCategory): string {
  return NOTIFICATION_CATEGORY_META[category]?.label || 'Уведомление'
}

/** Пояснение категории для пустого состояния */
export function notificationCategoryDescription(category: NotificationCategory): string {
  return NOTIFICATION_CATEGORY_META[category]?.description || 'В этом разделе пока нет уведомлений'
}

/**
 * Иконка типа уведомления (например `board.task_assigned` → назначение задачи).
 * Неизвестный тип → иконка категории.
 */
export function notificationTypeIcon(type: string | null | undefined, category: NotificationCategory): string {
  const meta = type ? NOTIFICATION_TYPE_META[type] : null
  return meta?.icon || notificationCategoryIcon(category)
}

/** Подпись типа уведомления (fallback — подпись категории) */
export function notificationTypeLabel(
  type: string | null | undefined,
  category: NotificationCategory
): string {
  const meta = type ? NOTIFICATION_TYPE_META[type] : null
  return meta?.label || notificationCategoryLabel(category)
}
