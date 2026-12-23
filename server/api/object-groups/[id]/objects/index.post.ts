// server/api/object-groups/[id]/objects/index.post.ts
/**
 * Назначение: Привязка существующих объектов к организации.
 * ⚠️ Требует право `objects.edit` (проверяется в мидлваре).
 *
 * @body { objectIds: number[], move?: boolean }
 *   move = true — разрешить перенос объектов из другой организации.
 */

import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { db } from '../../../../db'
import { objectGroups, objects } from '../../../../db/schema'
import { eq, inArray } from 'drizzle-orm'
import { notifyObjectChanged } from '../../../../socket/handlers/objects'

export default defineEventHandler(async (event) => {
  const groupId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(groupId) || groupId <= 0) {
    throw createError({ statusCode: 400, message: 'Некорректный ID организации' })
  }

  const [group] = await db.select().from(objectGroups).where(eq(objectGroups.id, groupId))
  if (!group) {
    throw createError({ statusCode: 404, message: 'Организация не найдена' })
  }

  const body = await readBody(event)
  const rawIds: unknown[] = Array.isArray(body?.objectIds) ? body.objectIds : []
  const objectIds: number[] = [...new Set<number>(
    rawIds
      .map(value => Number(value))
      .filter(value => Number.isInteger(value) && value > 0)
  )]

  if (!objectIds.length) {
    throw createError({ statusCode: 400, message: 'Выберите хотя бы один объект' })
  }

  const rows = await db
    .select({ id: objects.id, name: objects.name, groupId: objects.groupId })
    .from(objects)
    .where(inArray(objects.id, objectIds))

  if (rows.length !== objectIds.length) {
    const foundIds = new Set(rows.map(row => row.id))
    const missing = objectIds.filter(id => !foundIds.has(id))
    throw createError({ statusCode: 404, message: `Объекты не найдены: ${missing.join(', ')}` })
  }

  const conflicts = rows.filter(row => row.groupId && row.groupId !== groupId)
  if (conflicts.length && !body?.move) {
    throw createError({
      statusCode: 409,
      message: `Объекты уже привязаны к другой организации: ${conflicts.map(row => row.name).join(', ')}. Подтвердите перенос.`
    })
  }

  await db
    .update(objects)
    .set({ groupId, updatedAt: new Date() })
    .where(inArray(objects.id, objectIds))

  // Realtime: привязанные объекты + их прежние организации (при переносе)
  await notifyObjectChanged({
    objectIds,
    groupIds: [groupId, ...conflicts.map(row => row.groupId)],
    entity: 'object',
    action: 'updated'
  })

  return {
    groupId,
    attached: rows.map(row => ({ id: row.id, name: row.name })),
    movedFromOtherGroup: conflicts.map(row => ({ id: row.id, name: row.name, fromGroupId: row.groupId })),
    objectsCount: rows.length
  }
})
