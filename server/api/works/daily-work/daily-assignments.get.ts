// server/api/works/daily-work/daily-assignments.get.ts
/**
 * Назначение: Получение истории подённых назначений для контрагента за период
 * ⚠️ Требует право `canViewSalary` (проверяется в мидлваре)
 * 
 * @query { workerId: number, contractorType: 'worker'|'master'|'subcontractor', from: string (YYYY-MM-DD), to: string (YYYY-MM-DD) }
 * @returns { Array<{ id, workerId, contractorType, date, objectId, objectName, amount, percentage, workSource }> }
 */

import { defineEventHandler, getQuery, createError } from 'h3'
import { db } from '../../../db'
import { works, objects } from '../../../db/schema'
import { and, eq, gte, lte, isNotNull } from 'drizzle-orm'
import { getWorkContractorTable, isWorkContractorType } from '../../../utils/contractorTables'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  const workerId = Number(query.workerId)
  const contractorTypeRaw = query.contractorType
  const from = query.from as string
  const to = query.to as string

  if (!workerId || !isWorkContractorType(contractorTypeRaw) || !from || !to) {
    throw createError({ statusCode: 400, message: 'Отсутствуют обязательные параметры' })
  }

  const contractorType = contractorTypeRaw

  // Получаем дневную ставку работника (мастер / рабочий / подрядчик)
  const RateModel = getWorkContractorTable(contractorType)
  let dailyRate = 0
  if (RateModel) {
    const [row] = await db.select({ dailyRate: RateModel.dailyRate }).from(RateModel).where(eq(RateModel.id, workerId))
    dailyRate = Number(row?.dailyRate ?? 0)
  }

  if (dailyRate === 0) {
    return [] // Работник не на подневке
  }

  const result = await db
    .select({
      id: works.id,
      workerId: works.contractorId,
      contractorType: works.contractorType,
      operationDate: works.operationDate,
      objectId: works.objectId,
      objectName: objects.name,
      amount: works.workerAmount,
      workSource: works.workSource
    })
    .from(works)
    .leftJoin(objects, eq(works.objectId, objects.id))
    .where(
      and(
        eq(works.contractorId, workerId),
        eq(works.contractorType, contractorType),
        eq(works.workSource, 'daily'),
        isNotNull(works.operationDate),
        gte(works.operationDate, new Date(from)),
        lte(works.operationDate, new Date(to + 'T23:59:59'))
      )
    )
    .orderBy(works.operationDate)

  function getDateKey(date: Date | null): string {
    if (!date) return ''
    return date.toISOString().split('T')[0] ?? ''
  }

  // Группируем по дате для расчёта процентов
  const groupedByDate = new Map<string, typeof result>()
  
  for (const r of result) {
    const dateKey = getDateKey(r.operationDate)
    if (!dateKey) continue
    
    if (!groupedByDate.has(dateKey)) {
      groupedByDate.set(dateKey, [])
    }
    const group = groupedByDate.get(dateKey)
    if (group) {
      group.push(r)
    }
  }

  // Рассчитываем percentage для каждой записи
  return result.map(r => {
    const dateKey = getDateKey(r.operationDate)
    const recordsOnDate = groupedByDate.get(dateKey) ?? []
    const amount = Number(r.amount ?? 0)
    
    // Суммарная сумма за день
    const totalAmount = recordsOnDate.reduce((sum, rec) => sum + Number(rec.amount ?? 0), 0)
    
    let percentage: number
    
    if (totalAmount > dailyRate) {
      // ← МУЛЬТИ-КОНТРАГЕНТ: сумма за день превышает ставку
      // Считаем процент от totalAmount, чтобы сумма процентов была 100%
      percentage = Math.round((amount / totalAmount) * 100)
    } else {
      // ← ОБЫЧНЫЙ КОНТРАГЕНТ: считаем процент от dailyRate
      // Для полного дня: 100%, для пол дня: 50%
      percentage = Math.round((amount / dailyRate) * 100)
    }

    return {
      id: r.id,
      workerId: r.workerId,
      contractorType: r.contractorType as 'worker' | 'master' | 'subcontractor',
      date: dateKey,
      objectId: r.objectId,
      objectName: r.objectName || 'Неизвестный объект',
      amount,
      percentage,
      workSource: r.workSource as 'daily' | 'volume'
    }
  })
})
