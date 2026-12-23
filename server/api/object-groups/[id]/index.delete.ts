// server/api/object-groups/[id]/index.delete.ts
/**
 * Назначение: Удаление организации.
 * ⚠️ Требует право `objects.edit` (проверяется в мидлваре).
 *
 * Важно: объекты НЕ удаляются — они только отвязываются (group_id = NULL).
 * Пустые организации хранятся до явного удаления и могут быть использованы повторно.
 */

import { defineEventHandler, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { objectGroups, objects } from '../../../db/schema'
import { eq } from 'drizzle-orm'
import { notifyObjectChanged } from '../../../socket/handlers/objects'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'Некорректный ID организации' })
  }

  const [group] = await db.select().from(objectGroups).where(eq(objectGroups.id, id))
  if (!group) {
    throw createError({ statusCode: 404, message: 'Организация не найдена' })
  }

  const groupObjects = await db
    .select({ id: objects.id })
    .from(objects)
    .where(eq(objects.groupId, id))

  await db.transaction(async (tx) => {
    await tx
      .update(objects)
      .set({ groupId: null, updatedAt: new Date() })
      .where(eq(objects.groupId, id))

    await tx.delete(objectGroups).where(eq(objectGroups.id, id))
  })

  // Realtime: организация удалена, объекты отвязаны → обновить и их страницы
  await notifyObjectChanged({
    objectIds: groupObjects.map(row => row.id),
    groupIds: [id],
    entity: 'object-group',
    action: 'deleted'
  })

  return {
    id,
    name: group.name,
    detached: groupObjects.length,
    message: groupObjects.length
      ? `Организация удалена, отвязано объектов: ${groupObjects.length}`
      : 'Организация удалена'
  }
})
