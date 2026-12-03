// server/api/objects/[id]/group.get.ts
/**
 * Назначение: Контекст организации для карточки объекта:
 * сама организация, все её объекты (для вкладок) и общие итоги.
 * ⚠️ Требует право `objects.view` (проверяется в мидлваре).
 *
 * Если объект не привязан к организации — возвращает group: null.
 */

import { defineEventHandler, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { objects } from '../../../db/schema'
import { eq } from 'drizzle-orm'
import { getObjectGroupContext } from '../../../utils/objectGroupFinance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'Некорректный ID объекта' })
  }

  const [object] = await db
    .select({ id: objects.id, groupId: objects.groupId })
    .from(objects)
    .where(eq(objects.id, id))

  if (!object) {
    throw createError({ statusCode: 404, message: 'Объект не найден' })
  }

  if (!object.groupId) {
    return {
      currentObjectId: id,
      group: null,
      objects: [],
      totals: null
    }
  }

  const context = await getObjectGroupContext(object.groupId)
  if (!context) {
    return {
      currentObjectId: id,
      group: null,
      objects: [],
      totals: null
    }
  }

  return {
    currentObjectId: id,
    ...context
  }
})
