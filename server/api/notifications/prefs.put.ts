// server/api/notifications/prefs.put.ts
/**
 * ⚙️ PUT /api/notifications/prefs — включить/выключить тип уведомлений.
 *
 * @body NotificationPrefUpdateSchema
 *   { scope?: 'global' | 'board:<id>' | 'task:<id>', category, type?: string, enabled: boolean }
 *   scope по умолчанию 'global'; type по умолчанию '*' (вся категория).
 *
 * Upsert по (user_id, scope, category, type) — повторный вызов идемпотентен.
 * UI переключает три области: 'global' (общие настройки), 'board:<id>'
 * («Подписки на доски») и 'task:<id>' («Подписки на задачи»).
 *
 * ⚠️ Доступ: только свои настройки (userId из event.context.user).
 *
 * @returns { item: NotificationPrefDto }
 */
import { defineEventHandler, createError, readBody } from 'h3'
import { setUserNotificationPref } from '../../utils/notificationPrefs'
import { NotificationPrefUpdateSchema } from 'shared/types/notifications'
import type { DbUser } from '../../utils/permissions'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const rawBody = await readBody(event).catch(() => null)
  const parsed = NotificationPrefUpdateSchema.safeParse(rawBody ?? {})
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Некорректная настройка уведомлений' })
  }

  const item = await setUserNotificationPref(currentUser.id, parsed.data)
  return { item }
})
