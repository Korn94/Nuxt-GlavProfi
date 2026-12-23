// server/api/object-groups/index.post.ts
/**
 * Назначение: Создание организации (группы объектов).
 * ⚠️ Требует право `objects.create` (проверяется в мидлваре).
 *
 * @body { name: string, contactPerson?, phone?, email?, inn?, comment?, attachObjectId? }
 *   attachObjectId — сразу привязать существующий объект (объект не должен быть в другой группе).
 * @returns организация + objectsCount
 */

import { defineEventHandler, readBody, createError } from 'h3'
import { db } from '../../db'
import { objectGroups, objects } from '../../db/schema'
import { eq } from 'drizzle-orm'
import { notifyObjectChanged } from '../../socket/handlers/objects'

function normalizeString(value: unknown, maxLength: number): string | null {
  if (value === undefined || value === null) return null
  const text = String(value).trim()
  if (!text) return null
  return text.slice(0, maxLength)
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const name = normalizeString(body?.name, 255)

  if (!name) {
    throw createError({ statusCode: 400, message: 'Название организации обязательно' })
  }

  let attachObjectId: number | null = null
  if (body?.attachObjectId !== undefined && body.attachObjectId !== null && body.attachObjectId !== '') {
    attachObjectId = Number(body.attachObjectId)
    if (!Number.isInteger(attachObjectId) || attachObjectId <= 0) {
      throw createError({ statusCode: 400, message: 'Некорректный ID объекта' })
    }
  }

  const group = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(objectGroups)
      .values({
        name,
        contactPerson: normalizeString(body.contactPerson, 255),
        phone: normalizeString(body.phone, 50),
        email: normalizeString(body.email, 255),
        inn: normalizeString(body.inn, 20),
        comment: normalizeString(body.comment, 5000)
      })
      .$returningId()

    if (!created) {
      throw createError({ statusCode: 500, message: 'Не удалось создать организацию' })
    }

    let objectsCount = 0

    if (attachObjectId) {
      const [object] = await tx
        .select()
        .from(objects)
        .where(eq(objects.id, attachObjectId))

      if (!object) {
        throw createError({ statusCode: 404, message: 'Объект не найден' })
      }
      if (object.groupId) {
        throw createError({ statusCode: 409, message: 'Объект уже привязан к другой организации' })
      }

      await tx
        .update(objects)
        .set({ groupId: created.id, updatedAt: new Date() })
        .where(eq(objects.id, attachObjectId))

      objectsCount = 1
    }

    const [group] = await tx
      .select()
      .from(objectGroups)
      .where(eq(objectGroups.id, created.id))

    return { ...group, objectsCount }
  })

  // Realtime: новая организация (+ привязанный объект, если передан attachObjectId)
  await notifyObjectChanged({
    objectIds: attachObjectId ? [attachObjectId] : [],
    groupIds: [group.id],
    entity: 'object-group',
    action: 'created'
  })

  return group
})
