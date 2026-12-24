// server/api/objects/[id]/subcontract-agreements.get.ts
/**
 * Назначение: Список договоров субподряда объекта (вкладка «Подрядчики»).
 * ⚠️ Требует финансовый контур объекта (проверяется в мидлваре).
 *
 * Всегда возвращает договоры ТОЛЬКО текущего объекта (сводный режим ?view=all
 * на этот эндпоинт не влияет — как и вкладка «Документы»).
 *
 * @param {string} id — ID объекта (из пути)
 * @returns { SubcontractAgreementDTO[] } — договоры с названием подрядчика
 */

import { defineEventHandler, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { subcontractAgreements, subcontractors } from '../../../db/schema'
import { desc, eq } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const objectId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(objectId) || objectId <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID объекта' })
  }

  const rows = await db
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
    .where(eq(subcontractAgreements.objectId, objectId))
    .orderBy(desc(subcontractAgreements.agreementDate), desc(subcontractAgreements.id))

  return rows.map(row => ({
    ...row,
    amount: parseFloat(row.amount) || 0
  }))
})
