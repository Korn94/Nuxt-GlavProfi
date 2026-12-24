// server/api/objects/subcontract-agreements/[id].delete.ts
/**
 * Назначение: Удаление договора субподряда.
 * ⚠️ Требует финансовый контур объекта (проверяется в мидлваре).
 *
 * @param {string} id — ID договора субподряда (из пути)
 * @returns { message: string, id: number }
 */

import { defineEventHandler, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { subcontractAgreements } from '../../../db/schema'
import { notifyObjectChanged } from '../../../socket/handlers/objects'
import { eq } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const agreementId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(agreementId) || agreementId <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID договора' })
  }

  const [deleted] = await db
    .select()
    .from(subcontractAgreements)
    .where(eq(subcontractAgreements.id, agreementId))
  if (!deleted) throw createError({ statusCode: 404, message: 'Договор субподряда не найден' })

  await db.delete(subcontractAgreements).where(eq(subcontractAgreements.id, agreementId))

  // Realtime: договор субподряда удалён
  await notifyObjectChanged({
    objectIds: [deleted.objectId],
    entity: 'subcontract',
    action: 'deleted'
  })

  return { message: 'Договор субподряда удалён', id: agreementId }
})
