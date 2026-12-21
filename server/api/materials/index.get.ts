// server/api/materials/index.get.ts
/**
 * Назначение: Получение списка материалов с фильтрацией
 * ⚠️ Требует право `canViewObjects` (проверяется в мидлваре)
 *
 * @query { objectId?: number, groupId?: number, type?: 'incoming'|'outgoing', startDate?: string, endDate?: string }
 *   groupId — материалы всех объектов организации (для сводной вкладки карточки объекта).
 * @returns { Material[] } — массив записей материалов
 */

import { defineEventHandler, getQuery, createError } from 'h3'
import { db } from '../../db'
import { materials, objects } from '../../db/schema'
import { eq, gte, lte, and, sql, inArray } from 'drizzle-orm'
import { guardMaterialList } from '../../utils/financeGuard'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const query = getQuery(event)
  const objectId = query.objectId ? parseInt(query.objectId as string) : null
  const groupId = query.groupId ? parseInt(query.groupId as string) : null
  const type = query.type

  if (query.objectId && (!Number.isInteger(objectId) || Number(objectId) <= 0)) {
    throw createError({ statusCode: 400, message: 'Некорректный objectId' })
  }
  if (query.groupId && (!Number.isInteger(groupId) || Number(groupId) <= 0)) {
    throw createError({ statusCode: 400, message: 'Некорректный groupId' })
  }

  const filters: any[] = []

  if (objectId) {
    filters.push(eq(materials.objectId, objectId))
  } else if (groupId) {
    // Объекты группы фильтруем на сервере — произвольный список ID от клиента не принимаем
    const groupObjects = await db
      .select({ id: objects.id })
      .from(objects)
      .where(eq(objects.groupId, groupId))

    if (!groupObjects.length) return []

    filters.push(inArray(materials.objectId, groupObjects.map(row => row.id)))
  }

  if (type === 'incoming' || type === 'outgoing') filters.push(sql`${materials.type} = ${type}`)
  if (query.startDate) filters.push(gte(materials.operationDate, new Date(query.startDate as string)))
  if (query.endDate) filters.push(lte(materials.operationDate, new Date(query.endDate as string)))

  const rows = await db
    .select({ material: materials, objectName: objects.name })
    .from(materials)
    .leftJoin(objects, eq(materials.objectId, objects.id))
    .where(filters.length > 0 ? and(...filters) : undefined)

  // Финансовый контур: без финансовой роли сумма (`amount`) вырезается.
  return guardMaterialList(event, rows.map(({ material, objectName }) => ({
    ...material,
    objectName: objectName || null
  })))
})

