// server/api/works/daily-work/bulk.post.ts
/**
 * Назначение: Массовое создание подённых работ (одним запросом на несколько дат/объектов)
 * ⚠️ Требует право `canEditObjects` (проверяется в мидлваре)
 * 
 * @body { workerId: number, contractorType: 'worker'|'master'|'subcontractor', dates: string[], assignments: Array<{ objectId: number, amount: number }> }
 * @returns { success: boolean, count: number, ids: number[] }
 */

import { defineEventHandler, readBody, createError } from 'h3'
import { db } from '../../../db'
import { works } from '../../../db/schema'
import { logDailyWork } from '../../../utils/workDailyLog'
import { notifyObjectChanged } from '../../../socket/handlers/objects'
import { isWorkContractorType } from '../../../utils/contractorTables'

export interface BulkWorkPayload {
  workerId: number
  contractorType: 'worker' | 'master' | 'subcontractor'
  assignments: Array<{ objectId: number; amount: string | number }>
  dates: string[]
}

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const body = await readBody<BulkWorkPayload>(event)

  if (!body.workerId || !body.contractorType || !Array.isArray(body.dates) || !Array.isArray(body.assignments)) {
    throw createError({ statusCode: 400, message: 'Недостаточно данных' })
  }

  // Тип исполнителя: мастер / рабочий / подрядчик
  if (!isWorkContractorType(body.contractorType)) {
    throw createError({ statusCode: 400, message: `Неверный тип контрагента: ${body.contractorType}` })
  }

  if (body.dates.length === 0 || body.assignments.length === 0) {
    throw createError({ statusCode: 400, message: 'Даты и назначения не могут быть пустыми' })
  }

  const recordsToInsert: typeof works.$inferInsert[] = []

  for (const date of body.dates) {
    for (const assignment of body.assignments) {
      recordsToInsert.push({
        workerAmount: assignment.amount.toString(),
        comment: '',
        contractorId: body.workerId,
        contractorType: body.contractorType,
        workTypes: 'Подневка',
        workSource: 'daily',
        foremanId: null,
        accepted: false,
        rejectedReason: null,
        paid: false,
        paymentDate: null,
        operationDate: new Date(date),
        objectId: assignment.objectId
      })
    }
  }

  const result = await db.insert(works).values(recordsToInsert).$returningId()

  // 📝 Журнал изменений подневки: фиксируем создание
  const created = recordsToInsert.map((r, i) => ({ ...r, id: result[i]?.id }))
  await logDailyWork(event, 'created', created)

  // Realtime: подневка создана сразу по нескольким объектам
  await notifyObjectChanged({
    objectIds: body.assignments.map(a => Number(a.objectId)),
    entity: 'work',
    action: 'created'
  })

  return {
    success: true,
    count: result.length,
    ids: result.map(r => r.id)
  }
})
