// server/api/objects/[id]/contract.post.ts
/**
 * Назначение: Создание договора для объекта
 * ⚠️ Требует право `canEditObjects` (проверяется в мидлваре)
 * 
 * @param {string} id — ID объекта (из пути)
 * @body { type: 'edo'|'paper'|'invoice', status?: 'prepared', statusDate?, number?, date?, comment? }
 * @returns { Contract } — созданный договор (с авто-генерацией ID)
 */

import { defineEventHandler, readBody, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { objectContracts } from '../../../db/schema'
import { notifyObjectChanged } from '../../../socket/handlers/objects'
import { eq } from 'drizzle-orm'

const VALID_TYPES = ['edo', 'paper', 'invoice'] as const

/** 'YYYY-MM-DD' / 'YYYY-MM-DD HH:MM:SS' / пусто → datetime для БД или null */
function normalizeDate(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw} 00:00:00`
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) return raw
  throw createError({ statusCode: 400, message: 'Некорректный формат даты' })
}

/** Номер договора: обрезаем, пустую строку сохраняем как NULL */
function cleanNumber(value: unknown): string | null {
  if (value === undefined || value === null) return null
  const cleaned = String(value).trim().slice(0, 100)
  return cleaned || null
}

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const id = Number(getRouterParam(event, 'id'))
  if (isNaN(id)) throw createError({ statusCode: 400, message: 'Неверный ID' })

  const body = await readBody(event)
  const { type, status = 'prepared', statusDate, number, date, comment } = body

  if (!type || !VALID_TYPES.includes(type as any)) {
    throw createError({ statusCode: 400, message: 'Укажите корректный тип договора' })
  }

  // Проверяем, нет ли уже договора у объекта
  const [existing] = await db.select().from(objectContracts).where(eq(objectContracts.objectId, id)).limit(1)
  if (existing) throw createError({ statusCode: 409, message: 'Договор уже существует' })

  const values: Record<string, any> = {
    objectId: id,
    type,
    status,
    number: cleanNumber(number),
    date: normalizeDate(date),
    comment: comment === undefined || comment === null ? null : (String(comment) || null)
  }

  const normalizedStatusDate = normalizeDate(statusDate)
  if (normalizedStatusDate) values.statusDate = normalizedStatusDate

  const [newContract] = await db.insert(objectContracts).values(values as any).$returningId()

  // Realtime: у объекта появился договор
  await notifyObjectChanged({
    objectIds: [id],
    entity: 'contract',
    action: 'created'
  })

  return newContract
})
