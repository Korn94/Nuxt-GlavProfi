// server/api/notifications/index.get.ts
/**
 * 🔔 GET /api/notifications — лента уведомлений текущего пользователя.
 *
 * @query category?  leads|boards|system (без него — все уведомления)
 * @query limit?     размер страницы (по умолчанию 30, максимум 100)
 * @query offset?    смещение (по умолчанию 0)
 * @returns { items: NotificationDto[], total: number, unread: { all, byCategory } }
 *
 * ⚠️ Доступ: middleware уже проверил PROTECTED_PATHS — любой авторизованный,
 * и только СВОИ уведомления (userId из event.context.user, не из запроса).
 */
import { defineEventHandler, getQuery, createError } from 'h3'
import { normalizeListOffset } from '../../utils/pagination'
import { listForUser } from '../../services/notifications/service'
import {
  NOTIFICATIONS_MAX_PAGE_SIZE,
  NOTIFICATIONS_PAGE_SIZE,
  isNotificationCategory
} from 'shared/constants/notifications'
import type { DbUser } from '../../utils/permissions'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const query = getQuery(event)

  const rawCategory = query.category?.toString() || ''
  if (rawCategory && !isNotificationCategory(rawCategory)) {
    throw createError({ statusCode: 400, statusMessage: 'Неизвестная категория уведомлений' })
  }
  const category = rawCategory && isNotificationCategory(rawCategory) ? rawCategory : null

  const rawLimit = Number(query.limit)
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), NOTIFICATIONS_MAX_PAGE_SIZE)
      : NOTIFICATIONS_PAGE_SIZE
  const offset = normalizeListOffset(query.offset)

  return listForUser({ userId: currentUser.id, category, limit, offset })
})
