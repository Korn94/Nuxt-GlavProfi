// server/utils/adminDashboard/finance.ts
/**
 * Финансовые агрегаты сводки администратора: итоги за период, категории расходов,
 * динамика по месяцам и последние операции.
 */
import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { comings, expenses, materials, works, objects } from '../../db/schema'
import { inRange, num, pad } from './shared'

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

/** Последние операции (приходы + расходы) с названием объекта — берём только top-N из каждой таблицы */
export async function getRecentOperations(limit = 8) {
  const [cRows, eRows] = await Promise.all([
    db.select({
      id: comings.id, amount: comings.amount, comment: comings.comment,
      operationDate: comings.operationDate, objectId: comings.objectId, objectName: objects.name
    })
      .from(comings)
      .leftJoin(objects, eq(comings.objectId, objects.id))
      .orderBy(desc(comings.operationDate)).limit(limit),
    db.select({
      id: expenses.id, amount: expenses.amount, comment: expenses.comment,
      operationDate: expenses.operationDate, objectId: expenses.objectId,
      expenseType: expenses.expenseType, objectName: objects.name
    })
      .from(expenses)
      .leftJoin(objects, eq(expenses.objectId, objects.id))
      .orderBy(desc(expenses.operationDate)).limit(limit)
  ])

  const time = (d: unknown) => (d ? new Date(d as any).getTime() : 0)

  return [
    ...cRows.map(r => ({
      key: `c-${r.id}`, type: 'income' as const, amount: num(r.amount), comment: r.comment,
      operationDate: r.operationDate, objectId: r.objectId, objectName: r.objectName,
      category: null as string | null
    })),
    ...eRows.map(r => ({
      key: `e-${r.id}`, type: 'expense' as const, amount: num(r.amount), comment: r.comment,
      operationDate: r.operationDate, objectId: r.objectId, objectName: r.objectName,
      category: r.expenseType as string | null
    }))
  ]
    // Операции без даты уходят в конец и не маскируют свежие
    .sort((a, b) => time(b.operationDate) - time(a.operationDate))
    .slice(0, limit)
}
