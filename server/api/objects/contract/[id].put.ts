// server/api/objects/contract/[id].put.ts
/**
 * Назначение: Обновление данных договора объекта (тип, статус, номер, даты, комментарий)
 * ⚠️ Требует право `canEditObjects` (проверяется в мидлваре)
 * 
 * @param {string} id — ID договора (из пути)
 * @body { type?, status?, statusDate?, number?, date?, comment? }
 * @returns { Contract } — обновлённый договор
 */

import { defineEventHandler, readBody, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { objectContracts } from '../../../db/schema'
import { notifyObjectChanged } from '../../../socket/handlers/objects'
import { eq } from 'drizzle-orm'

const VALID_TYPES = ['unassigned', 'none', 'edo', 'paper', 'invoice'] as const
const VALID_STATUSES = ['prepared', 'sent', 'awaiting', 'signed', 'cancelled'] as const

/** 'YYYY-MM-DD' / 'YYYY-MM-DD HH:MM:SS' / пусто → datetime для БД или null */
function normalizeDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw} 00:00:00`
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) return raw
  throw createError({ statusCode: 400, message: `Некорректный формат даты (${field})` })
}

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const contractId = Number(getRouterParam(event, 'id'))
  if (isNaN(contractId)) throw createError({ statusCode: 400, message: 'Неверный ID договора' })

  const body = await readBody(event)
  const { type, status, statusDate, number, date, comment } = body

  const updateData: Record<string, any> = {}
  let hasChanges = false

  if (type !== undefined && VALID_TYPES.includes(type as any)) { updateData.type = type; hasChanges = true }

  if (status !== undefined && VALID_STATUSES.includes(status as any)) { updateData.status = status; hasChanges = true }

  if (statusDate !== undefined) {
    updateData.statusDate = normalizeDate(statusDate, 'дата статуса')
    hasChanges = true
  }

  if (number !== undefined) {
    const cleaned = number === null ? '' : String(number).trim().slice(0, 100)
    updateData.number = cleaned || null
    hasChanges = true
  }

  if (date !== undefined) {
    updateData.date = normalizeDate(date, 'дата договора')
    hasChanges = true
  }

  if (comment !== undefined) { updateData.comment = comment === '' ? null : comment; hasChanges = true }

  if (!hasChanges) throw createError({ statusCode: 400, message: 'Нет данных для обновления' })

  // ✅ Автоматическое обновление поля updatedAt
  updateData.updatedAt = new Date()

  await db.update(objectContracts).set(updateData).where(eq(objectContracts.id, contractId))

  const [updated] = await db.select().from(objectContracts).where(eq(objectContracts.id, contractId))
  if (!updated) throw createError({ statusCode: 404, message: 'Договор не найден' })

  // Realtime: договор изменён (статус/тип/реквизиты)
  await notifyObjectChanged({
    objectIds: [updated.objectId],
    entity: 'contract',
    action: 'updated'
  })

  return updated
})
