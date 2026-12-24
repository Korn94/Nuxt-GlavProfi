// server/api/objects/[id]/subcontract-agreements.post.ts
/**
 * Назначение: Добавление подрядчика (договора субподряда) на объект.
 * ⚠️ Требует финансовый контур объекта (проверяется в мидлваре).
 *
 * Обязателен только подрядчик (`subcontractorId`). Номер, дата, сумма,
 * предмет, статус и комментарий — необязательные (можно заполнить позже).
 *
 * @param {string} id — ID объекта (из пути)
 * @body { subcontractorId: number, number?, agreementDate?, subject?, amount?, status?, comment? }
 * @returns { SubcontractAgreementDTO } — созданный договор
 */

import { defineEventHandler, readBody, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { objects, subcontractAgreements, subcontractors } from '../../../db/schema'
import { notifyObjectChanged } from '../../../socket/handlers/objects'
import { normalizeSubcontractAgreementInput } from 'shared/utils/subcontractAgreement'
import { eq } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const objectId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(objectId) || objectId <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID объекта' })
  }

  const body = await readBody(event)
  const normalized = normalizeSubcontractAgreementInput(body, { requireSubcontractor: true })
  if (!normalized.ok) throw createError({ statusCode: 400, message: normalized.error })

  const patch = normalized.value
  const subcontractorId = patch.subcontractorId as number

  const [object] = await db.select({ id: objects.id }).from(objects).where(eq(objects.id, objectId))
  if (!object) throw createError({ statusCode: 404, message: 'Объект не найден' })

  const [subcontractor] = await db
    .select({ id: subcontractors.id, name: subcontractors.name })
    .from(subcontractors)
    .where(eq(subcontractors.id, subcontractorId))
  if (!subcontractor) throw createError({ statusCode: 400, message: 'Подрядчик не найден' })

  const user = event.context.user as { id?: number } | undefined

  const [inserted] = await db.insert(subcontractAgreements).values({
    subcontractorId,
    objectId,
    number: patch.number ?? null,
    agreementDate: patch.agreementDate ?? null,
    subject: patch.subject ?? null,
    amount: patch.amount ?? '0.00',
    status: patch.status ?? 'draft',
    comment: patch.comment ?? null,
    createdBy: user?.id ?? null
  }).$returningId()

  if (!inserted?.id) throw createError({ statusCode: 500, message: 'Не удалось создать договор субподряда' })

  const [created] = await db
    .select()
    .from(subcontractAgreements)
    .where(eq(subcontractAgreements.id, inserted.id))
  if (!created) throw createError({ statusCode: 500, message: 'Не удалось создать договор субподряда' })

  // Realtime: изменения во вкладке «Подрядчики» и счётчики объекта
  await notifyObjectChanged({
    objectIds: [objectId],
    entity: 'subcontract',
    action: 'created'
  })

  return {
    ...created,
    amount: parseFloat(created.amount) || 0,
    subcontractorName: subcontractor.name
  }
})
