// server/api/notifications/prefs.get.ts
/**
 * ⚙️ GET /api/notifications/prefs — настройки уведомлений текущего пользователя.
 *
 * @returns NotificationPrefsResponse { items: NotificationPrefDto[] }
 *   Строки — только СОХРАНЁННЫЕ переопределения (scope/global, category, type, enabled).
 *   Значения по умолчанию для остальных типов клиент берёт из
 *   NOTIFICATION_CATEGORY_META[category].defaultEnabled (shared/constants/notifications.ts).
 *
 * ⚠️ Доступ: middleware уже проверил PROTECTED_PATHS — любой авторизованный,
 * и только СВОИ настройки (userId из event.context.user, не из запроса).
 */
import { defineEventHandler, createError } from 'h3'
import { listUserNotificationPrefs } from '../../utils/notificationPrefs'
import type { DbUser } from '../../utils/permissions'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const items = await listUserNotificationPrefs(currentUser.id)
  return { items }
})
