// server/utils/adminDashboard/finance.ts
/**
 * Финансовые агрегаты сводки администратора: итоги за период, категории расходов,
 * динамика по месяцам и последние операции.
 */
import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { comings, expenses, materials, works, objects, masters, workers, foremans, offices, subcontractors } from '../../db/schema'
import { inRange, num, pad, resolveContractorName, sortOperationsByDateDesc } from './shared'

const TREND_MONTHS = 6

/** Итоги за период. «Баланс материалов» = поступления − наши расходы (как в /api/balance) */
export async function getFinance(from: Date, to: Date) {
  const [[c], [e], [m], [w]] = await Promise.all([
    db.select({ sum: sql<string>`COALESCE(SUM(${comings.amount}), 0)` })
      .from(comings).where(inRange(comings.operationDate, from, to)),
    db.select({ sum: sql<string>`COALESCE(SUM(${expenses.amount}), 0)` })
      .from(expenses).where(inRange(expenses.operationDate, from, to)),
    db.select({
      incoming: sql<string>`COALESCE(SUM(CASE WHEN ${materials.type} = 'incoming' THEN ${materials.amount} ELSE 0 END), 0)`,
      outgoing: sql<string>`COALESCE(SUM(CASE WHEN ${materials.type} = 'outgoing' THEN ${materials.amount} ELSE 0 END), 0)`
    }).from(materials).where(inRange(materials.operationDate, from, to)),
    db.select({ sum: sql<string>`COALESCE(SUM(${works.workerAmount}), 0)` })
      .from(works).where(and(eq(works.paid, false), inRange(works.operationDate, from, to)))
  ])

  return {
    comings: num(c?.sum),
    expenses: num(e?.sum),
    materialsBalance: num(m?.incoming) - num(m?.outgoing),
    pendingWorks: num(w?.sum)
  }
}

/** Расходы по ВСЕМ категориям (без жёсткого списка) — сумма категорий сходится с «Расходами» */
export async function getCategories(from: Date, to: Date) {
  const rows = await db
    .select({
      type: expenses.expenseType,
      total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)`
    })
    .from(expenses)
    .where(inRange(expenses.operationDate, from, to))
    .groupBy(expenses.expenseType)

  return rows
    .map(r => ({ type: r.type || 'Прочее', total: num(r.total) }))
    .filter(r => r.total > 0)
    .sort((a, b) => b.total - a.total)
}

/** Динамика приходов/расходов по месяцам: последние 6 месяцев, заканчивая месяцем конца периода */
export async function getTrend(periodEnd: Date) {
  const firstMonth = new Date(periodEnd.getFullYear(), periodEnd.getMonth() - (TREND_MONTHS - 1), 1)
  // sql.raw для формата: параметризованный формат ломает GROUP BY (ONLY_FULL_GROUP_BY)
  const ym = (column: any) => sql<string>`DATE_FORMAT(${column}, ${sql.raw("'%Y-%m'")})`

  const [cRows, eRows] = await Promise.all([
    db.select({ ym: ym(comings.operationDate), total: sql<string>`COALESCE(SUM(${comings.amount}), 0)` })
      .from(comings)
      .where(inRange(comings.operationDate, firstMonth, periodEnd))
      .groupBy(ym(comings.operationDate)),
    db.select({ ym: ym(expenses.operationDate), total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)` })
      .from(expenses)
      .where(inRange(expenses.operationDate, firstMonth, periodEnd))
      .groupBy(ym(expenses.operationDate))
  ])

  const cMap = new Map(cRows.map(r => [r.ym, num(r.total)]))
  const eMap = new Map(eRows.map(r => [r.ym, num(r.total)]))

  return Array.from({ length: TREND_MONTHS }, (_, i) => {
    const d = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + i, 1)
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
    const income = cMap.get(key) || 0
    const expense = eMap.get(key) || 0
    return { month: key, comings: income, expenses: expense, profit: income - expense }
  })
}

/** Месяцев в году — для помесячного сравнения «год к году» */
const YEAR_MONTHS = 12

/**
 * Помесячное сравнение финансов: текущий календарный год vs прошлый год.
 * Возвращает 12 месяцев (январь…декабрь) с приходами/расходами/прибылью за оба года.
 */
export async function getYearCompare(now: Date = new Date()) {
  const year = now.getFullYear()
  const prevYear = year - 1
  const from = new Date(prevYear, 0, 1)
  const to = new Date(year, 11, 31, 23, 59, 59, 999)
  // sql.raw для формата: параметризованный формат ломает GROUP BY (ONLY_FULL_GROUP_BY)
  const ym = (column: any) => sql<string>`DATE_FORMAT(${column}, ${sql.raw("'%Y-%m'")})`

  const [cRows, eRows] = await Promise.all([
    db.select({ ym: ym(comings.operationDate), total: sql<string>`COALESCE(SUM(${comings.amount}), 0)` })
      .from(comings)
      .where(inRange(comings.operationDate, from, to))
      .groupBy(ym(comings.operationDate)),
    db.select({ ym: ym(expenses.operationDate), total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)` })
      .from(expenses)
      .where(inRange(expenses.operationDate, from, to))
      .groupBy(ym(expenses.operationDate))
  ])

  const cMap = new Map(cRows.map(r => [r.ym, num(r.total)]))
  const eMap = new Map(eRows.map(r => [r.ym, num(r.total)]))

  /** Итоги конкретного месяца конкретного года: приходы, расходы, прибыль */
  const monthValues = (y: number, m: number) => {
    const key = `${y}-${pad(m)}`
    const income = cMap.get(key) || 0
    const expense = eMap.get(key) || 0
    return { comings: income, expenses: expense, profit: income - expense }
  }

  return {
    year,
    prevYear,
    months: Array.from({ length: YEAR_MONTHS }, (_, i) => ({
      month: i + 1,
      cur: monthValues(year, i + 1),
      prev: monthValues(prevYear, i + 1)
    }))
  }
}

/** Кол-во последних операций, которое берём из каждой таблицы (приходы / расходы) */
const RECENT_PER_TYPE = 10

/**
 * Последние операции (приходы + расходы) с контрагентом и названием объекта.
 * Берём top-N из каждой таблицы без привязки к периоду дашборда (всегда самые свежие),
 * объединяем и сортируем по дате: до 2×perType записей, клиент показывает нужный срез.
 */
export async function getRecentOperations(perType = RECENT_PER_TYPE) {
  const [cRows, eRows] = await Promise.all([
    db.select({
      id: comings.id, amount: comings.amount, comment: comings.comment,
      operationDate: comings.operationDate, objectId: comings.objectId, objectName: objects.name
    })
      .from(comings)
      .leftJoin(objects, eq(comings.objectId, objects.id))
      .orderBy(desc(comings.operationDate)).limit(perType),
    db.select({
      id: expenses.id, amount: expenses.amount, comment: expenses.comment,
      operationDate: expenses.operationDate, objectId: expenses.objectId,
      expenseType: expenses.expenseType, objectName: objects.name,
      contractorId: expenses.contractorId, contractorType: expenses.contractorType,
      masterName: masters.name, workerName: workers.name,
      foremanName: foremans.name, officeName: offices.name,
      subcontractorName: subcontractors.name
    })
      .from(expenses)
      .leftJoin(objects, eq(expenses.objectId, objects.id))
      // Как в /api/expenses: контрагент берётся из нужной таблицы по contractorType
      .leftJoin(masters, eq(expenses.contractorId, masters.id))
      .leftJoin(workers, eq(expenses.contractorId, workers.id))
      .leftJoin(foremans, eq(expenses.contractorId, foremans.id))
      .leftJoin(offices, eq(expenses.contractorId, offices.id))
      .leftJoin(subcontractors, eq(expenses.contractorId, subcontractors.id))
      .orderBy(desc(expenses.operationDate)).limit(perType)
  ])

  return sortOperationsByDateDesc([
    ...cRows.map(r => ({
      key: `c-${r.id}`, kind: 'coming' as const, type: 'income' as const, amount: num(r.amount),
      comment: r.comment, operationDate: r.operationDate, objectId: r.objectId, objectName: r.objectName,
      category: null as string | null,
      contractorId: null as number | null,
      contractorType: null as string | null,
      contractorName: null as string | null
    })),
    ...eRows.map(r => ({
      key: `e-${r.id}`, kind: 'expense' as const, type: 'expense' as const, amount: num(r.amount),
      comment: r.comment, operationDate: r.operationDate, objectId: r.objectId, objectName: r.objectName,
      category: r.expenseType as string | null,
      contractorId: r.contractorId ?? null,
      contractorType: r.contractorType ?? null,
      contractorName: resolveContractorName({
        contractorType: r.contractorType,
        masterName: r.masterName, workerName: r.workerName,
        foremanName: r.foremanName, officeName: r.officeName,
        subcontractorName: r.subcontractorName
      })
    }))
  ])
}
