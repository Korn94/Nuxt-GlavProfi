// server/utils/adminDashboard/objects.ts
/**
 * Сводка по объектам: статусы, просроченные и ближайшие по сроку, документы, прибыльность.
 * Всё считается одним проходом по спискам из БД (без N+1, без выгрузки смет/операций).
 */
import { eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { objects, objectContracts, objectInvoices, objectActs, materials, foremans } from '../../db/schema'
import { DAY_MS, num } from './shared'

const UPCOMING_DAYS = 14
const TOP = 5

const docEmpty = () => ({ unsignedContracts: 0, unpaidInvoices: 0, actsToSign: 0 })

export async function getObjectsBlock() {
  const [objectRows, foremanRows, contractRows, invoiceRows, actRows, materialRows] = await Promise.all([
    db.select({
      id: objects.id,
      name: objects.name,
      address: objects.address,
      status: objects.status,
      plannedEndDate: objects.plannedEndDate,
      completedDate: objects.completedDate,
      foremanId: objects.foremanId,
      totalIncome: objects.totalIncome,
      totalWorks: objects.totalWorks
    }).from(objects),
    db.select({ id: foremans.id, name: foremans.name }).from(foremans),
    db.select({ objectId: objectContracts.objectId, type: objectContracts.type, status: objectContracts.status })
      .from(objectContracts),
    // «Неоплаченный» счёт — статус не 'paid' (отметка об оплате ставится вручную)
    db.select({
      objectId: objectInvoices.objectId,
      open: sql<string>`COALESCE(SUM(CASE WHEN ${objectInvoices.status} <> 'paid' THEN 1 ELSE 0 END), 0)`
    }).from(objectInvoices).groupBy(objectInvoices.objectId),
    db.select({
      objectId: objectActs.objectId,
      open: sql<string>`COALESCE(SUM(CASE WHEN ${objectActs.status} <> 'signed' THEN 1 ELSE 0 END), 0)`
    }).from(objectActs).groupBy(objectActs.objectId),
    db.select({
      objectId: materials.objectId,
      type: materials.type,
      total: sql<string>`COALESCE(SUM(${materials.amount}), 0)`
    }).from(materials).groupBy(materials.objectId, materials.type)
  ])

  const foremanName = new Map(foremanRows.map(f => [Number(f.id), f.name]))
  const contractByObject = new Map(contractRows.map(c => [Number(c.objectId), c]))
  const openInvoices = new Map(invoiceRows.map(r => [Number(r.objectId), num(r.open)]))
  const openActs = new Map(actRows.map(r => [Number(r.objectId), num(r.open)]))
  const matIn = new Map<number, number>()
  const matOut = new Map<number, number>()
  for (const r of materialRows) {
    (r.type === 'incoming' ? matIn : matOut).set(Number(r.objectId), num(r.total))
  }

  const stats = { active: 0, waiting: 0, completed: 0, canceled: 0, inProgress: 0, total: 0 }
  const documents = { inProgress: docEmpty(), completed: docEmpty() }
  const overdue: any[] = []
  const upcoming: any[] = []
  const profitRows: any[] = []

  const now = Date.now()
  const horizon = now + UPCOMING_DAYS * DAY_MS

  for (const obj of objectRows) {
    const id = Number(obj.id)
    stats[obj.status]++
    if (obj.status === 'canceled') continue
    stats.total++

    const inProgress = obj.status === 'active' || obj.status === 'waiting'
    if (inProgress) stats.inProgress++

    // Договор не считаем «неподписанным», если он не нужен ('none') или отменён
    const bucket = inProgress ? documents.inProgress : documents.completed
    const contract = contractByObject.get(id)
    const contractNeeded = !contract || (contract.type !== 'none' && contract.status !== 'cancelled')
    if (contractNeeded && contract?.status !== 'signed') bucket.unsignedContracts++
    bucket.unpaidInvoices += openInvoices.get(id) || 0
    bucket.actsToSign += openActs.get(id) || 0

    const plannedEnd = obj.plannedEndDate ? new Date(obj.plannedEndDate).getTime() : NaN
    const base = {
      id,
      name: obj.name,
      address: obj.address,
      plannedEndDate: obj.plannedEndDate,
      foremanName: obj.foremanId ? foremanName.get(Number(obj.foremanId)) || null : null
    }

    // Объект фактически завершён (проставлена «Фактическая дата»), даже если статус ещё «Активный»
    // из-за незакрытых документов/финансов — сроки сдачи к нему не применяются
    const isFinished = Boolean(obj.completedDate)

    if (obj.status === 'active' && !isFinished && !Number.isNaN(plannedEnd)) {
      if (plannedEnd < now) {
        overdue.push({ ...base, daysOverdue: Math.max(1, Math.ceil((now - plannedEnd) / DAY_MS)) })
      } else if (plannedEnd <= horizon) {
        upcoming.push({ ...base, daysLeft: Math.max(0, Math.ceil((plannedEnd - now) / DAY_MS)) })
      }
    }

    // Прибыльность — та же формула, что в server/utils/calculateObjectFinance.ts
    if (inProgress) {
      const income = num(obj.totalIncome)
      const worksSum = num(obj.totalWorks)
      if (income > 0 || worksSum > 0) {
        const profit = income + (matIn.get(id) || 0) - (matOut.get(id) || 0) - worksSum
        profitRows.push({
          id, name: obj.name, status: obj.status, income, profit,
          margin: income > 0 ? Math.round((profit / income) * 1000) / 10 : null
        })
      }
    }
  }

  overdue.sort((a, b) => b.daysOverdue - a.daysOverdue)
  upcoming.sort((a, b) => a.daysLeft - b.daysLeft)
  profitRows.sort((a, b) => b.profit - a.profit)

  return {
    objects: {
      stats,
      // Полное количество — отдельно от обрезанного списка (раньше счётчик показывал максимум 3)
      overdueTotal: overdue.length,
      overdue: overdue.slice(0, TOP),
      upcomingTotal: upcoming.length,
      upcoming: upcoming.slice(0, TOP)
    },
    documents,
    profitability: {
      best: profitRows.filter(r => r.profit > 0).slice(0, TOP),
      worst: profitRows.filter(r => r.profit < 0).reverse().slice(0, TOP)
    }
  }
}
