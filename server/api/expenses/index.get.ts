// server/api/expenses/index.get.ts
/**
 * Назначение: Получение списка расходов с фильтрацией и данными контрагентов/объектов
 * ⚠️ Требует право `canViewFinance` (проверяется в мидлваре)
 * 
 * Постранично: limit (по умолчанию 50, максимум 200) + offset (по умолчанию 0).
 * Сортировка: сначала новые (по дате операции, при равных датах — по id).
 *
 * @query { startDate?, endDate?, contractorType?, contractorId?, expenseType?, limit?, offset? }
 * @returns { expenses: Array<Expense & { contractorName: string, objectName?: string }>, total: number }
 *   total — общее количество расходов под фильтры (для «дозагрузки» на клиенте)
 */

import { defineEventHandler, getQuery, createError } from 'h3'
import { db } from '../../db'
import { expenses, workers, masters, objects, foremans, offices, subcontractors } from '../../db/schema'
import { and, eq, gte, lte, desc, count } from 'drizzle-orm'
import { normalizeListLimit, normalizeListOffset } from '../../utils/pagination'

const ALLOWED_TYPES = ['master', 'worker', 'foreman', 'office', 'subcontractor'] as const
type ContractorType = typeof ALLOWED_TYPES[number]

/** Типы расходов — совпадают с enum колонки `expenses.expense_type` */
const ALLOWED_EXPENSE_TYPES = ['Работа', 'Налог', 'Зарплата', 'Реклама', 'Кредит', 'Топливо', 'ГлавПрофи'] as const
type ExpenseType = typeof ALLOWED_EXPENSE_TYPES[number]

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const query = getQuery(event)
  const filters = []

  // Фильтр по дате
  if (query.startDate) {
    const startDate = new Date(query.startDate as string)
    if (isNaN(startDate.getTime())) throw createError({ statusCode: 400, message: 'Неверный формат startDate' })
    filters.push(gte(expenses.operationDate, startDate))
  }
  if (query.endDate) {
    const endDate = new Date(query.endDate as string)
    if (isNaN(endDate.getTime())) throw createError({ statusCode: 400, message: 'Неверный формат endDate' })
    filters.push(lte(expenses.operationDate, endDate))
  }

  // Фильтр по контрагенту
  if (query.contractorType) {
    if (!ALLOWED_TYPES.includes(query.contractorType as ContractorType)) {
      throw createError({ statusCode: 400, message: 'Неверный тип контрагента' })
    }
    filters.push(eq(expenses.contractorType, query.contractorType as ContractorType))
  }
  if (query.contractorId) {
    const contractorId = parseInt(query.contractorId as string)
    if (isNaN(contractorId)) throw createError({ statusCode: 400, message: 'contractorId должен быть числом' })
    filters.push(eq(expenses.contractorId, contractorId))
  }

  // Фильтр по категории расхода (кнопки «Работа», «Налог», ... на странице операций)
  if (query.expenseType) {
    if (!ALLOWED_EXPENSE_TYPES.includes(query.expenseType as ExpenseType)) {
      throw createError({ statusCode: 400, message: 'Неверный тип расхода' })
    }
    filters.push(eq(expenses.expenseType, query.expenseType as ExpenseType))
  }

  const where = filters.length > 0 ? and(...filters) : undefined
  const limit = normalizeListLimit(query.limit)
  const offset = normalizeListOffset(query.offset)

  const [countRow, result] = await Promise.all([
    // total — без join'ов контрагентов: считаем только сами расходы под фильтры
    db.select({ value: count() }).from(expenses).where(where),

    db
      .select({
        expense: expenses,
        worker: workers,
        master: masters,
        object: objects,
        foreman: foremans,
        office: offices,
        subcontractor: subcontractors
      })
      .from(expenses)
      .leftJoin(workers, eq(expenses.contractorId, workers.id))
      .leftJoin(masters, eq(expenses.contractorId, masters.id))
      .leftJoin(foremans, eq(expenses.contractorId, foremans.id))
      .leftJoin(offices, eq(expenses.contractorId, offices.id))
      .leftJoin(subcontractors, eq(expenses.contractorId, subcontractors.id))
      .leftJoin(objects, eq(expenses.objectId, objects.id))
      .where(where)
      // id — стабильный tie-breaker: без него записи с одинаковой датой могут
      // «гулять» между страницами (дубли / пропуски при дозагрузке по offset)
      .orderBy(desc(expenses.operationDate), desc(expenses.id))
      .limit(limit)
      .offset(offset)
  ])

  const rows = result.map(({ expense, worker, master, foreman, office, subcontractor, object }) => ({
    ...expense,
    contractorName:
      expense.contractorType === 'worker' ? worker?.name || 'Неизвестный рабочий' :
      expense.contractorType === 'master' ? master?.name || 'Неизвестный мастер' :
      expense.contractorType === 'foreman' ? foreman?.name || 'Неизвестный прораб' :
      expense.contractorType === 'subcontractor' ? subcontractor?.name || 'Неизвестный подрядчик' :
      office?.name || 'Неизвестный офис',
    objectName: object?.name
  }))

  return {
    expenses: rows,
    total: Number(countRow[0]?.value ?? 0)
  }
})
