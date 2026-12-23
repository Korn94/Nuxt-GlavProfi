// server/api/works/index.post.ts
/**
 * Назначение: Создание новой работы/задания
 * ⚠️ Требует право `canEditObjects` (проверяется в мидлваре)
 * 
 * @body { workerAmount: number, contractorId: number, contractorType: string, objectId: number, comment?, workTypes?, workSource?, foremanId?, paid?, paymentDate?, operationDate? }
 * @returns { Work } — созданная работа (с авто-генерацией ID и полей)
 */

import { defineEventHandler, readBody, createError } from 'h3'
import { db } from '../../db'
import { works } from '../../db/schema'
import { logDailyWork } from '../../utils/workDailyLog'
import { hasUserPermission, type DbUser } from '../../utils/permissions'
import { notifyObjectChanged } from '../../socket/handlers/objects'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const body = await readBody(event)

  if (!body.workerAmount || !body.contractorId || !body.contractorType || !body.objectId) {
    throw createError({ statusCode: 400, message: 'Недостаточно данных для создания работы' })
  }

  // Тип контрагента работы: мастер / рабочий / прораб (прораб — когда работы
  // списываются на него вместе с бригадой).
  const WORK_CONTRACTOR_TYPES = ['master', 'worker', 'foreman'] as const
  if (!WORK_CONTRACTOR_TYPES.includes(body.contractorType)) {
    throw createError({ statusCode: 400, message: `Неверный тип контрагента: ${body.contractorType}` })
  }

  // 🕒 Подневка (исключение по продукту): прораб создаёт назначения по праву
  // `daily-work.create`. Такие записи принудительно помечаются как подённые
  // и неоплаченные — чтобы через этот путь нельзя было создать «объёмную»
  // или оплаченную работу (это уже деньги, только финансовый контур).
  const user = event.context.user as DbUser | undefined
  const canCreateWorks = user ? await hasUserPermission(user, 'works', 'create') : false
  const dailyOnly = !canCreateWorks

  if (dailyOnly) {
    if (!user || !(await hasUserPermission(user, 'daily-work', 'create'))) {
      throw createError({ statusCode: 403, message: 'Доступ запрещён. Требуется право: works.create' })
    }
  }

  const now = new Date()
  const workSource = dailyOnly ? 'daily' : (body.workSource || 'volume')

  const [newWork] = await db.insert(works).values({
    workerAmount: body.workerAmount,
    comment: body.comment || '',
    contractorId: body.contractorId,
    contractorType: body.contractorType,
    workTypes: dailyOnly ? 'Подневка' : (body.workTypes || 'Прочее'),
    workSource,
    foremanId: body.foremanId || null,
    accepted: false,
    rejectedReason: null,
    paid: dailyOnly ? false : (body.paid || false),
    paymentDate: dailyOnly ? null : (body.paymentDate || null),
    operationDate: body.operationDate ? new Date(body.operationDate) : now,
    objectId: body.objectId
  }).$returningId()

  // 📝 Журнал изменений подневки: фиксируем создание (только для подневки)
  if (newWork?.id) {
    await logDailyWork(event, 'created', {
      id: newWork.id,
      workSource,
      contractorType: body.contractorType,
      contractorId: body.contractorId,
      objectId: body.objectId,
      operationDate: body.operationDate ? new Date(body.operationDate) : now,
      workerAmount: body.workerAmount
    })
  }

  // Realtime: новая работа → операции и финансы объекта (+ список объектов)
  await notifyObjectChanged({
    objectIds: [body.objectId],
    entity: 'work',
    action: 'created'
  })

  return newWork
})
