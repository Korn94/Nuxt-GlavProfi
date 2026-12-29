// server/api/notifications/unread-count.get.ts
/**
 * 🔔 GET /api/notifications/unread-count — счётчики непрочитанных (для колокольчика).
 *
 * Лёгкий эндпоинт: его опрашивает клиент (раз в минуту) и обновляет после действий.
 *
 * @returns { all: number, byCategory: Record<'leads'|'boards'|'system', number> }
 *
 * ⚠️ Доступ: только свои данные (userId из event.context.user).
 */
import { defineEventHandler, createError } from 'h3'
import { getUnreadCounts } from '../../services/notifications/service'
import type { DbUser } from '../../utils/permissions'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  return getUnreadCounts(currentUser.id)
})
