// server/api/objects/[id]/index.put.ts
/**
 * Назначение: Обновление данных объекта строительства
 * ⚠️ Требует право `canEditObjects` (проверяется в мидлваре)
 * 
 * @param {string} id — ID объекта (из пути)
 * @body { name?, status?, address?, startDate?, plannedEndDate?, completedDate?, source?, contractType?, comment?, foremanId?, groupId? }
 *   Даты: 'YYYY-MM-DD' / 'YYYY-MM-DD HH:mm:ss' / ISO → календарный день МСК
 *   ('YYYY-MM-DD 00:00:00'), пусто → NULL (см. shared/utils/objectDates).
 *   contractType — тип договора, хранится в `object_contracts.type` (колонки в
 *   `objects` нет); для 'edo'|'paper'|'invoice' без договора создаётся строка
 *   договора со статусом 'prepared'.
 *   groupId: number — привязать к организации; null — отвязать.
 * @returns { Object & { contractType: string } } — обновлённый объект
 */

import { defineEventHandler, readBody, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { objects, objectGroups, objectContracts } from '../../../db/schema'
import { eq } from 'drizzle-orm'
import { guardObjectRow } from '../../../utils/financeGuard'
import { notifyObjectChanged } from '../../../socket/handlers/objects'
import { toDbDateTime } from 'shared/utils/objectDates'

/** Допустимые типы договора (`object_contracts.type`) */
const VALID_CONTRACT_TYPES = ['unassigned', 'none', 'edo', 'paper', 'invoice'] as const
/** Типы, для которых договор считается заведённым (создаём строку договора) */
const REAL_CONTRACT_TYPES: readonly string[] = ['edo', 'paper', 'invoice']

/**
 * Дата объекта → DATETIME для БД (или null).
 * Принимает 'YYYY-MM-DD', 'YYYY-MM-DD HH:mm:ss', ISO и ''/null — всё приводится
 * к календарному дню по МСК ('YYYY-MM-DD 00:00:00'), см. shared/utils/objectDates.
 * Непустое невалидное значение — 400 (не пишем мусор в DATETIME).
 */
function normalizeObjectDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null
  const normalized = toDbDateTime(value)
  if (!normalized) {
    throw createError({ statusCode: 400, message: `Некорректный формат даты (${field})` })
  }
  return normalized
}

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
  if (body.startDate !== undefined) updates.startDate = normalizeObjectDate(body.startDate, 'дата начала')
  if (body.plannedEndDate !== undefined) updates.plannedEndDate = normalizeObjectDate(body.plannedEndDate, 'плановая дата завершения')
  if (body.completedDate !== undefined) updates.completedDate = normalizeObjectDate(body.completedDate, 'фактическая дата завершения')
  if (body.source !== undefined) updates.source = body.source
  if (body.comment !== undefined) updates.comment = body.comment
  if (body.foremanId !== undefined) updates.foremanId = body.foremanId === null ? null : Number(body.foremanId)

  // Тип договора: колонки `contractType` в таблице `objects` нет — тип хранится
  // в `object_contracts.type` (как в PUT /api/objects/contract/[id]).
  let contractType: string | undefined
  if (body.contractType !== undefined) {
    if (!VALID_CONTRACT_TYPES.includes(body.contractType)) {
      throw createError({ statusCode: 400, message: 'Некорректный тип договора' })
    }
    contractType = body.contractType
  }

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

  // Менять можно и один тип договора — без полей самой строки `objects`
  if (Object.keys(updates).length === 0 && contractType === undefined) {
    throw createError({ statusCode: 400, message: 'Нет данных для обновления' })
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date()
    await db.update(objects).set(updates).where(eq(objects.id, id))
  }

  // ── Тип договора (object_contracts) ──────────────────────────────────
  if (contractType !== undefined) {
    const [contract] = await db
      .select()
      .from(objectContracts)
      .where(eq(objectContracts.objectId, id))
      .limit(1)

    if (contract) {
      if (contract.type !== contractType) {
        await db.update(objectContracts)
          .set({ type: contractType, updatedAt: new Date() } as any)
          .where(eq(objectContracts.id, contract.id))
      }
    } else if (REAL_CONTRACT_TYPES.includes(contractType)) {
      // Как POST /api/objects/[id]/contract: новая строка договора, статус по умолчанию
      await db.insert(objectContracts).values({
        objectId: id,
        type: contractType,
        status: 'prepared'
      } as any)
    }
    // 'unassigned' / 'none' без договора сохранять некуда — строку не создаём
    // (иначе «Договоры: X из Y» и список объектов считали бы пустой договор)
  }

  const [updated] = await db.select().from(objects).where(eq(objects.id, id))
  if (!updated) throw createError({ statusCode: 404, message: 'Объект не найден' })

  // Актуальный тип договора — чтобы карточка обновилась без дополнительного запроса
  const [actualContract] = await db
    .select({ type: objectContracts.type })
    .from(objectContracts)
    .where(eq(objectContracts.objectId, id))
    .limit(1)

  // Realtime: данные/статус объекта изменились. Передаём и старую, и новую
  // организацию — при переносе обновиться должны обе (плюс сам объект и список).
  await notifyObjectChanged({
    objectIds: [id],
    groupIds: [currentObject.groupId, updated.groupId],
    entity: 'object',
    action: 'updated'
  })

  return guardObjectRow(event, {
    ...updated,
    contractType: actualContract?.type || 'unassigned'
  })
})
