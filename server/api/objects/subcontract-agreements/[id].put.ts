// server/api/objects/subcontract-agreements/[id].put.ts
/**
 * Назначение: Обновление договора субподряда (частичное — все поля опциональны).
 * ⚠️ Требует финансовый контур объекта (проверяется в мидлваре).
 *
 * @param {string} id — ID договора субподряда (из пути)
 * @body { subcontractorId?, number?, agreementDate?, subject?, amount?, status?, comment? }
 * @returns { SubcontractAgreementDTO } — обновлённый договор
 */

import { defineEventHandler, readBody, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { subcontractAgreements, subcontractors } from '../../../db/schema'
import { notifyObjectChanged } from '../../../socket/handlers/objects'
import { normalizeSubcontractAgreementInput } from 'shared/utils/subcontractAgreement'
import { eq } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const agreementId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(agreementId) || agreementId <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID договора' })
  }

  const [existing] = await db
    .select()
    .from(subcontractAgreements)
    .where(eq(subcontractAgreements.id, agreementId))
  if (!existing) throw createError({ statusCode: 404, message: 'Договор субподряда не найден' })

  const body = await readBody(event)
  const normalized = normalizeSubcontractAgreementInput(body)
  if (!normalized.ok) throw createError({ statusCode: 400, message: normalized.error })

  const patch = normalized.value
  if (Object.keys(patch).length === 0) {
    throw createError({ statusCode: 400, message: 'Нет данных для обновления' })
  }

  if (patch.subcontractorId !== undefined) {
    const [subcontractor] = await db
      .select({ id: subcontractors.id })
      .from(subcontractors)
      .where(eq(subcontractors.id, patch.subcontractorId))
    if (!subcontractor) throw createError({ statusCode: 400, message: 'Подрядчик не найден' })
  }

  await db
    .update(subcontractAgreements)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(subcontractAgreements.id, agreementId))

  const [updated] = await db
    .select({
      id: subcontractAgreements.id,
      subcontractorId: subcontractAgreements.subcontractorId,
      objectId: subcontractAgreements.objectId,
      number: subcontractAgreements.number,
      agreementDate: subcontractAgreements.agreementDate,
      subject: subcontractAgreements.subject,
      amount: subcontractAgreements.amount,
      status: subcontractAgreements.status,
      comment: subcontractAgreements.comment,
      createdBy: subcontractAgreements.createdBy,
      createdAt: subcontractAgreements.createdAt,
      updatedAt: subcontractAgreements.updatedAt,
      subcontractorName: subcontractors.name
    })
    .from(subcontractAgreements)
    .leftJoin(subcontractors, eq(subcontractAgreements.subcontractorId, subcontractors.id))
    .where(eq(subcontractAgreements.id, agreementId))
  if (!updated) throw createError({ statusCode: 500, message: 'Не удалось обновить договор субподряда' })

  // Realtime: договор субподряда изменён
  await notifyObjectChanged({
    objectIds: [existing.objectId],
    entity: 'subcontract',
    action: 'updated'
  })

  return { ...updated, amount: parseFloat(updated.amount) || 0 }
})
