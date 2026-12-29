// server/api/notifications/[id]/read.post.ts
/**
 * 🔔 POST /api/notifications/[id]/read — отметить уведомление прочитанным.
 *
 * Клик по уведомлению на странице /cabinet/notifications вызывает этот эндпоинт.
 * Чужое/несуществующее уведомление — 404 (выборка всегда с условием user_id).
 *
 * @returns { item: NotificationDto, unread: { all, byCategory } }
 */
import { defineEventHandler, createError, getRouterParam } from 'h3'
import { markRead } from '../../../services/notifications/service'
import type { DbUser } from '../../../utils/permissions'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  if (!rawId || !Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Некорректный ID уведомления' })
  }

  return markRead(currentUser.id, id)
})
