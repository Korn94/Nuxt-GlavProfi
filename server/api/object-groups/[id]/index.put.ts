// server/api/object-groups/[id]/index.put.ts
/**
 * Назначение: Обновление организации (название, контакты, комментарий).
 * ⚠️ Требует право `objects.edit` (проверяется в мидлваре).
 */

import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { db } from '../../../db'
import { objectGroups, objects } from '../../../db/schema'
import { eq, sql } from 'drizzle-orm'
import { notifyObjectChanged } from '../../../socket/handlers/objects'

function normalizeString(value: unknown, maxLength: number): string | null {
  if (value === undefined || value === null) return null
  const text = String(value).trim()
  if (!text) return null
  return text.slice(0, maxLength)
}

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'Некорректный ID организации' })
  }

  const body = await readBody(event)
  const [current] = await db.select().from(objectGroups).where(eq(objectGroups.id, id))
  if (!current) {
    throw createError({ statusCode: 404, message: 'Организация не найдена' })
  }

  const updates: Record<string, any> = {}

  if (body?.name !== undefined) {
    const name = normalizeString(body.name, 255)
    if (!name) throw createError({ statusCode: 400, message: 'Название организации не может быть пустым' })
    updates.name = name
  }

  if (body?.contactPerson !== undefined) updates.contactPerson = normalizeString(body.contactPerson, 255)
  if (body?.phone !== undefined) updates.phone = normalizeString(body.phone, 50)
  if (body?.email !== undefined) updates.email = normalizeString(body.email, 255)
  if (body?.inn !== undefined) updates.inn = normalizeString(body.inn, 20)
  if (body?.comment !== undefined) updates.comment = normalizeString(body.comment, 5000)

  if (Object.keys(updates).length === 0) {
    throw createError({ statusCode: 400, message: 'Нет данных для обновления' })
  }

  updates.updatedAt = new Date()

  await db.update(objectGroups).set(updates).where(eq(objectGroups.id, id))

  const [updated] = await db.select().from(objectGroups).where(eq(objectGroups.id, id))
  const [countRow] = await db
    .select({ count: sql<number>`COUNT(*)`.mapWith(Number) })
    .from(objects)
    .where(eq(objects.groupId, id))

  // Realtime: карточка организации и groupName в списке объектов
  await notifyObjectChanged({
    groupIds: [id],
    entity: 'object-group',
    action: 'updated'
  })

  return {
    ...updated,
    objectsCount: Number(countRow?.count) || 0
  }
})
