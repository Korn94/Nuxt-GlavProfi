// server/api/notifications/read-all.post.ts
/**
 * 🔔 POST /api/notifications/read-all — прочитать все уведомления.
 *
 * @body { category?: 'leads'|'boards'|'system' | null }
 *   без категории (или null) — все уведомления пользователя;
 *   с категорией — только выбранный раздел («прочитать всё в разделе»).
 * @returns { updated: number, unread: { all, byCategory } }
 *
 * ⚠️ Доступ: только свои уведомления (userId из event.context.user).
 */
import { defineEventHandler, createError, readBody } from 'h3'
import { z } from 'zod'
import { markAllRead } from '../../services/notifications/service'
import { NotificationCategorySchema } from 'shared/types/notifications'
import type { DbUser } from '../../utils/permissions'

const BodySchema = z.object({
  category: NotificationCategorySchema.nullish()
})

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const rawBody = await readBody(event).catch(() => null)
  const parsed = BodySchema.safeParse(rawBody ?? {})
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Неизвестная категория уведомлений' })
  }

  return markAllRead(currentUser.id, parsed.data.category ?? null)
})
