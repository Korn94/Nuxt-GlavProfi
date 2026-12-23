// server/api/objects/[id]/index.put.ts
/**
 * Назначение: Обновление данных объекта строительства
 * ⚠️ Требует право `canEditObjects` (проверяется в мидлваре)
 * 
 * @param {string} id — ID объекта (из пути)
 * @body { name?, status?, address?, startDate?, plannedEndDate?, completedDate?, source?, contractType?, comment?, foremanId?, groupId? }
 *   groupId: number — привязать к организации; null — отвязать.
 * @returns { Object } — обновлённый объект
 */

import { defineEventHandler, readBody, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { objects, objectGroups } from '../../../db/schema'
import { eq } from 'drizzle-orm'
import { guardObjectRow } from '../../../utils/financeGuard'
import { notifyObjectChanged } from '../../../socket/handlers/objects'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const id = Number(getRouterParam(event, 'id'))
  if (isNaN(id)) throw createError({ statusCode: 400, message: 'Неверный ID' })

  const body = await readBody(event)
  const [currentObject] = await db.select().from(objects).where(eq(objects.id, id))
  if (!currentObject) throw createError({ statusCode: 404, message: 'Объект не найден' })

  const updates: Record<string, any> = {}
  if (body.name !== undefined) updates.name = body.name
  
  if (body.status !== undefined && body.status !== currentObject.status) {
    updates.status = body.status
    updates.statusDate = new Date().toISOString().slice(0, 19).replace('T', ' ')
  }
  
  if (body.address !== undefined) updates.address = body.address
  if (body.startDate !== undefined) updates.startDate = body.startDate
  if (body.plannedEndDate !== undefined) updates.plannedEndDate = body.plannedEndDate
  if (body.completedDate !== undefined) updates.completedDate = body.completedDate
  if (body.source !== undefined) updates.source = body.source
  if (body.contractType !== undefined) updates.contractType = body.contractType
  if (body.comment !== undefined) updates.comment = body.comment
  if (body.foremanId !== undefined) updates.foremanId = body.foremanId === null ? null : Number(body.foremanId)

  // Организация (группа объектов): null — отвязать от организации
  if (body.groupId !== undefined) {
    if (body.groupId === null || body.groupId === '') {
      updates.groupId = null
    } else {
      const groupId = Number(body.groupId)
      if (!Number.isInteger(groupId) || groupId <= 0) {
        throw createError({ statusCode: 400, message: 'Некорректный ID организации' })
      }

      const [group] = await db
        .select({ id: objectGroups.id })
        .from(objectGroups)
        .where(eq(objectGroups.id, groupId))

      if (!group) throw createError({ statusCode: 404, message: 'Организация не найдена' })
      updates.groupId = groupId
    }
  }

  if (Object.keys(updates).length === 0) throw createError({ statusCode: 400, message: 'Нет данных для обновления' })

  updates.updatedAt = new Date()

  await db.update(objects).set(updates).where(eq(objects.id, id))

  const [updated] = await db.select().from(objects).where(eq(objects.id, id))
  if (!updated) throw createError({ statusCode: 404, message: 'Объект не найден' })

  // Realtime: данные/статус объекта изменились. Передаём и старую, и новую
  // организацию — при переносе обновиться должны обе (плюс сам объект и список).
  await notifyObjectChanged({
    objectIds: [id],
    groupIds: [currentObject.groupId, updated.groupId],
    entity: 'object',
    action: 'updated'
  })

  return guardObjectRow(event, updated)
})
