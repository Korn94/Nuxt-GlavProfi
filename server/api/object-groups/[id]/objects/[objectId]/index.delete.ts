// server/api/object-groups/[id]/objects/[objectId]/index.delete.ts
/**
 * Назначение: Отвязка объекта от организации (объект остаётся).
 * ⚠️ Требует право `objects.edit` (проверяется в мидлваре).
 */

import { defineEventHandler, getRouterParam, createError } from 'h3'
import { db } from '../../../../../db'
import { objects } from '../../../../../db/schema'
import { eq } from 'drizzle-orm'
import { notifyObjectChanged } from '../../../../../socket/handlers/objects'

export default defineEventHandler(async (event) => {
  const groupId = Number(getRouterParam(event, 'id'))
  const objectId = Number(getRouterParam(event, 'objectId'))

  if (!Number.isInteger(groupId) || groupId <= 0 || !Number.isInteger(objectId) || objectId <= 0) {
    throw createError({ statusCode: 400, message: 'Некорректные параметры' })
  }

  const [object] = await db.select().from(objects).where(eq(objects.id, objectId))
  if (!object) {
    throw createError({ statusCode: 404, message: 'Объект не найден' })
  }
  if (object.groupId !== groupId) {
    throw createError({ statusCode: 400, message: 'Объект не привязан к этой организации' })
  }

  await db
    .update(objects)
    .set({ groupId: null, updatedAt: new Date() })
    .where(eq(objects.id, objectId))

  // Realtime: объект отвязан — обновить его страницу, организацию и список объектов.
  // groupId передаём явно: после отвязки объект в организации уже не числится.
  await notifyObjectChanged({
    objectIds: [objectId],
    groupIds: [groupId],
    entity: 'object',
    action: 'updated'
  })

  return {
    objectId,
    groupId,
    detached: true,
    message: 'Объект отвязан от организации'
  }
})
