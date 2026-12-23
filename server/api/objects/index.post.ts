// server/api/objects/index.post.ts
/**
 * Назначение: Создание нового объекта строительства
 * ⚠️ Требует право `canEditObjects` (проверяется в мидлваре)
 *
 * @body { name: string, status: 'active'|'waiting'|'completed'|'canceled',
 *   groupId?: number|null, address?, startDate?, plannedEndDate?, completedDate?,
 *   source?, comment?, foremanId? }
 * @returns { Object } — созданный объект (с авто-инициализацией балансов)
 */

import { defineEventHandler, readBody, createError } from 'h3'
import { db } from '../../db'
import { objects, objectGroups } from '../../db/schema'
import { eq } from 'drizzle-orm'
import { guardObjectRow } from '../../utils/financeGuard'
import { notifyObjectChanged } from '../../socket/handlers/objects'

const VALID_STATUSES = ['active', 'waiting', 'completed', 'canceled'] as const

const VALID_SOURCES = [
  'Avito',
  'Сарафанка',
  'Сайт',
  'Сайт + Директ',
  'Вновь обратившийся',
  'Прочее'
] as const

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const body = await readBody(event)

  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || !body?.status) {
    throw createError({ statusCode: 400, message: 'Название и статус обязательны' })
  }

  if (!VALID_STATUSES.includes(body.status)) {
    throw createError({ statusCode: 400, message: 'Недопустимый статус объекта' })
  }

  if (body.source && !VALID_SOURCES.includes(body.source)) {
    throw createError({ statusCode: 400, message: 'Недопустимый источник объекта' })
  }

  let groupId: number | null = null
  if (body.groupId !== undefined && body.groupId !== null && body.groupId !== '') {
    groupId = Number(body.groupId)
    if (!Number.isInteger(groupId) || groupId <= 0) {
      throw createError({ statusCode: 400, message: 'Некорректный ID организации' })
    }

    const [group] = await db
      .select({ id: objectGroups.id })
      .from(objectGroups)
      .where(eq(objectGroups.id, groupId))

    if (!group) {
      throw createError({ statusCode: 404, message: 'Организация не найдена' })
    }
  }

  const [created] = await db
    .insert(objects)
    .values({
      name,
      status: body.status,
      address: body.address ?? null,
      comment: body.comment ?? null,
      startDate: body.startDate || null,
      plannedEndDate: body.plannedEndDate || null,
      completedDate: body.completedDate || null,
      source: body.source || null,
      foremanId: body.foremanId ? Number(body.foremanId) : null,
      groupId,
      totalIncome: '0.00',
      totalWorks: '0.00',
      profit: '0.00',
      totalBalance: '0.00'
      // createdAt / updatedAt подставятся автоматически по default в схеме
    })
    .$returningId()

  if (!created) {
    throw createError({ statusCode: 500, message: 'Не удалось создать объект' })
  }

  // ⚠️ Раньше здесь возвращался первый объект из таблицы — теперь именно созданный
  const [newObject] = await db
    .select()
    .from(objects)
    .where(eq(objects.id, created.id))

  // Realtime: новый объект в списке объектов (+ в организации, если задана)
  await notifyObjectChanged({
    objectIds: [created.id],
    groupIds: [groupId],
    entity: 'object',
    action: 'created'
  })

  return guardObjectRow(event, newObject)
})

