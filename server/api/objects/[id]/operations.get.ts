// server/api/objects/[id]/operations.get.ts
/**
 * Назначение: Получение операций объекта (приходы + работы).
 * ⚠️ Требует право `canViewFinance` (проверяется в мидлваре)
 *
 * @param {string} id — ID объекта (из пути)
 * @query { view?: 'all' } — все объекты организации
 * @returns { comings: Coming[], works: Work[], scope, objectIds }
 *   В каждой строке дополнительно есть objectName (для колонки «Объект»).
 */

import { defineEventHandler, getRouterParam, getQuery, createError } from 'h3'
import { db } from '../../../db'
import { comings, works, objects } from '../../../db/schema'
import { eq, inArray } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'ID объекта обязателен' })
  }

  const [object] = await db.select().from(objects).where(eq(objects.id, id))
  if (!object) throw createError({ statusCode: 404, message: 'Объект не найден' })

  const query = getQuery(event)
  const viewAll = query.view === 'all'

  let objectIds: number[] = [id]
  let scope: 'object' | 'group' = 'object'

  if (viewAll && object.groupId) {
    const groupObjects = await db
      .select({ id: objects.id })
      .from(objects)
      .where(eq(objects.groupId, object.groupId))

    if (groupObjects.length) {
      objectIds = groupObjects.map(row => row.id)
      scope = 'group'
    }
  }

  const [comingsList, worksList] = await Promise.all([
    db
      .select({ coming: comings, objectName: objects.name })
      .from(comings)
      .leftJoin(objects, eq(comings.objectId, objects.id))
      .where(inArray(comings.objectId, objectIds)),

    db
      .select({ work: works, objectName: objects.name })
      .from(works)
      .leftJoin(objects, eq(works.objectId, objects.id))
      .where(inArray(works.objectId, objectIds))
  ])

  return {
    scope,
    groupId: object.groupId,
    objectIds,
    comings: comingsList.map(({ coming, objectName }) => ({ ...coming, objectName })),
    works: worksList.map(({ work, objectName }) => ({ ...work, objectName }))
  }
})

