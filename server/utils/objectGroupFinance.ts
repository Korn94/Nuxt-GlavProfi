// server/utils/objectGroupFinance.ts
/**
 * Агрегаты по организации (группе объектов).
 *
 * ⚠️ Суммы считаются из первичных таблиц (comings / works / materials / object_budget),
 * а не сложением денормализованных objects.total_income / total_works — так значения
 * на вкладке «Все объекты» всегда совпадают с карточками отдельных объектов.
 */

import { and, desc, eq, inArray, sum } from 'drizzle-orm'
import { db } from '../db'
import {
  objects,
  objectGroups,
  comings,
  works,
  materials,
  expenses,
  objectBudget,
  objectInvoices,
  objectActs,
  objectContracts
} from '../db/schema'
import { calculateObjectFinance } from './calculateObjectFinance'

export interface ObjectFinanceRow {
  objectId: number
  totalIncome: number
  totalWorks: number
  materialIncoming: number
  materialOutgoing: number
  materialBalance: number
  expenses: number
  profit: number
  totalBalance: number
  budgetTotal: number
  budgetCompleted: number
}

export interface ObjectGroupTotals {
  objectsCount: number
  totalIncome: number
  totalWorks: number
  materialIncoming: number
  materialOutgoing: number
  materialBalance: number
  expenses: number
  profit: number
  totalBalance: number
  budgetTotal: number
  budgetCompleted: number
  expensesTotal: number
  invoices: { total: number; paid: number; amount: number; paidAmount: number }
  acts: { total: number; signed: number; amount: number; signedAmount: number }
  contracts: { total: number; signed: number }
}

function emptyRow(objectId: number): ObjectFinanceRow {
  return {
    objectId,
    totalIncome: 0,
    totalWorks: 0,
    materialIncoming: 0,
    materialOutgoing: 0,
    materialBalance: 0,
    expenses: 0,
    profit: 0,
    totalBalance: 0,
    budgetTotal: 0,
    budgetCompleted: 0
  }
}

function emptyTotals(): ObjectGroupTotals {
  return {
    objectsCount: 0,
    totalIncome: 0,
    totalWorks: 0,
    materialIncoming: 0,
    materialOutgoing: 0,
    materialBalance: 0,
    expenses: 0,
    profit: 0,
    totalBalance: 0,
    budgetTotal: 0,
    budgetCompleted: 0,
    expensesTotal: 0,
    invoices: { total: 0, paid: 0, amount: 0, paidAmount: 0 },
    acts: { total: 0, signed: 0, amount: 0, signedAmount: 0 },
    contracts: { total: 0, signed: 0 }
  }
}

function normalizeIds(objectIds: number[]): number[] {
  return [...new Set(
    objectIds
      .map(id => Number(id))
      .filter(id => Number.isInteger(id) && id > 0)
  )]
}

/**
 * Возвращает агрегаты по набору объектов:
 * - totals — общие суммы по группе;
 * - byObject — разбивка по каждому объекту.
 */
export async function getObjectGroupFinance(objectIds: number[]) {
  const ids = normalizeIds(objectIds)
  if (!ids.length) {
    return { totals: emptyTotals(), byObject: new Map<number, ObjectFinanceRow>() }
  }

  const [
    incomeRows,
    worksRows,
    materialRows,
    budgetRows,
    budgetDoneRows,
    expensesRows,
    invoiceRows,
    actRows,
    contractRows
  ] = await Promise.all([
    db.select({ objectId: comings.objectId, total: sum(comings.amount).mapWith(Number) })
      .from(comings)
      .where(inArray(comings.objectId, ids))
      .groupBy(comings.objectId),

    db.select({ objectId: works.objectId, total: sum(works.workerAmount).mapWith(Number) })
      .from(works)
      .where(and(inArray(works.objectId, ids), eq(works.paid, true)))
      .groupBy(works.objectId),

    db.select({ objectId: materials.objectId, type: materials.type, total: sum(materials.amount).mapWith(Number) })
      .from(materials)
      .where(inArray(materials.objectId, ids))
      .groupBy(materials.objectId, materials.type),

    db.select({ objectId: objectBudget.objectId, total: sum(objectBudget.amount).mapWith(Number) })
      .from(objectBudget)
      .where(inArray(objectBudget.objectId, ids))
      .groupBy(objectBudget.objectId),

    db.select({ objectId: objectBudget.objectId, total: sum(objectBudget.amount).mapWith(Number) })
      .from(objectBudget)
      .where(and(inArray(objectBudget.objectId, ids), eq(objectBudget.workProgress, 'completed')))
      .groupBy(objectBudget.objectId),

    db.select({ objectId: expenses.objectId, total: sum(expenses.amount).mapWith(Number) })
      .from(expenses)
      .where(inArray(expenses.objectId, ids))
      .groupBy(expenses.objectId),

    db.select({ objectId: objectInvoices.objectId, status: objectInvoices.status, amount: objectInvoices.amount })
      .from(objectInvoices)
      .where(inArray(objectInvoices.objectId, ids)),

    db.select({ objectId: objectActs.objectId, status: objectActs.status, amount: objectActs.amount })
      .from(objectActs)
      .where(inArray(objectActs.objectId, ids)),

    db.select({ objectId: objectContracts.objectId, status: objectContracts.status })
      .from(objectContracts)
      .where(inArray(objectContracts.objectId, ids))
  ])

  const byObject = new Map<number, ObjectFinanceRow>()
  for (const id of ids) byObject.set(id, emptyRow(id))

  for (const row of incomeRows) {
    const item = byObject.get(Number(row.objectId))
    if (item) item.totalIncome = Number(row.total) || 0
  }

  for (const row of worksRows) {
    const item = byObject.get(Number(row.objectId))
    if (item) item.totalWorks = Number(row.total) || 0
  }

  for (const row of materialRows) {
    const item = byObject.get(Number(row.objectId))
    if (!item) continue
    if (row.type === 'incoming') item.materialIncoming = Number(row.total) || 0
    else if (row.type === 'outgoing') item.materialOutgoing = Number(row.total) || 0
  }

  for (const row of budgetRows) {
    const item = byObject.get(Number(row.objectId))
    if (item) item.budgetTotal = Number(row.total) || 0
  }

  for (const row of budgetDoneRows) {
    const item = byObject.get(Number(row.objectId))
    if (item) item.budgetCompleted = Number(row.total) || 0
  }

  let expensesTotal = 0
  for (const row of expensesRows) {
    expensesTotal += Number(row.total) || 0
  }

  // Финальные расчёты по каждому объекту — через общий калькулятор, чтобы совпадало с карточкой
  for (const item of byObject.values()) {
    const finance = calculateObjectFinance(item)
    item.materialBalance = finance.materialBalance
    item.expenses = finance.expenses
    item.profit = finance.profit
    item.totalBalance = finance.totalBalance
  }

  const rows = [...byObject.values()]
  const totalIncome = rows.reduce((s, i) => s + i.totalIncome, 0)
  const totalWorks = rows.reduce((s, i) => s + i.totalWorks, 0)
  const materialIncoming = rows.reduce((s, i) => s + i.materialIncoming, 0)
  const materialOutgoing = rows.reduce((s, i) => s + i.materialOutgoing, 0)
  const budgetTotal = rows.reduce((s, i) => s + i.budgetTotal, 0)
  const budgetCompleted = rows.reduce((s, i) => s + i.budgetCompleted, 0)

  const finance = calculateObjectFinance({ totalIncome, totalWorks, materialIncoming, materialOutgoing })

  const invoices = {
    total: invoiceRows.length,
    paid: invoiceRows.filter(i => i.status === 'paid').length,
    amount: invoiceRows.reduce((s, i) => s + (Number(i.amount) || 0), 0),
    paidAmount: invoiceRows
      .filter(i => i.status === 'paid')
      .reduce((s, i) => s + (Number(i.amount) || 0), 0)
  }

  const acts = {
    total: actRows.length,
    signed: actRows.filter(a => a.status === 'signed').length,
    amount: actRows.reduce((s, a) => s + (Number(a.amount) || 0), 0),
    signedAmount: actRows
      .filter(a => a.status === 'signed')
      .reduce((s, a) => s + (Number(a.amount) || 0), 0)
  }

  const contracts = {
    total: contractRows.length,
    signed: contractRows.filter(c => c.status === 'signed').length
  }

  const totals: ObjectGroupTotals = {
    objectsCount: ids.length,
    totalIncome,
    totalWorks,
    materialIncoming,
    materialOutgoing,
    materialBalance: finance.materialBalance,
    expenses: finance.expenses,
    profit: finance.profit,
    totalBalance: finance.totalBalance,
    budgetTotal,
    budgetCompleted,
    expensesTotal,
    invoices,
    acts,
    contracts
  }

  return { totals, byObject }
}

/**
 * Полный контекст организации: сама организация, её объекты с финансами и общие итоги.
 * Возвращает null, если организации нет.
 */
export async function getObjectGroupContext(groupId: number) {
  const [group] = await db
    .select()
    .from(objectGroups)
    .where(eq(objectGroups.id, groupId))

  if (!group) return null

  const groupObjects = await db
    .select()
    .from(objects)
    .where(eq(objects.groupId, groupId))
    // Новые объекты — первыми (слева во вкладках), старые — справа.
    // id desc — стабильный порядок, если объекты созданы в одну секунду.
    .orderBy(desc(objects.createdAt), desc(objects.id))

  const { totals, byObject } = await getObjectGroupFinance(groupObjects.map(o => o.id))

  return {
    group,
    objects: groupObjects.map(object => ({
      ...object,
      finance: byObject.get(object.id) || emptyRow(object.id)
    })),
    totals: { ...totals, objectsCount: groupObjects.length }
  }
}


