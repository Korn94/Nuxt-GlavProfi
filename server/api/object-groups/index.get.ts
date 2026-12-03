// server/api/object-groups/index.get.ts
/**
 * Назначение: Список организаций (групп объектов) с количеством объектов.
 * ⚠️ Требует право `objects.view` (проверяется в мидлваре).
 *
 * Пустые организации тоже возвращаются (objectsCount = 0) — их можно
 * использовать повторно при привязке объектов.
 */

import { defineEventHandler } from 'h3'
import { db } from '../../db'
import { objectGroups, objects } from '../../db/schema'
import { isNotNull, sql } from 'drizzle-orm'

export default defineEventHandler(async () => {
  const [groups, counts] = await Promise.all([
    db.select().from(objectGroups).orderBy(objectGroups.name),
    db
      .select({
        groupId: objects.groupId,
        count: sql<number>`COUNT(*)`.mapWith(Number)
      })
      .from(objects)
      .where(isNotNull(objects.groupId))
      .groupBy(objects.groupId)
  ])

  const countByGroup = new Map<number, number>(
    counts.map(row => [Number(row.groupId), Number(row.count) || 0])
  )

  return groups.map(group => ({
    ...group,
    objectsCount: countByGroup.get(group.id) || 0
  }))
})
