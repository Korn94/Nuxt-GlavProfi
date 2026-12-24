// server/utils/adminDashboard/contractors.ts
/**
 * Сводка по контрагентам (мастера, рабочие, прорабы, офис, подрядчики) — по активным записям.
 * Баланс > 0 — «нам должны», баланс < 0 — «мы должны» (как и на прежнем дашборде).
 */
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { masters, workers, foremans, offices, subcontractors } from '../../db/schema'
import { num } from './shared'

const TOP = 5

export async function getContractors() {
  const [m, w, f, o, s] = await Promise.all([
    db.select({ id: masters.id, name: masters.name, balance: masters.balance }).from(masters).where(eq(masters.isActive, true)),
    db.select({ id: workers.id, name: workers.name, balance: workers.balance }).from(workers).where(eq(workers.isActive, true)),
    db.select({ id: foremans.id, name: foremans.name, balance: foremans.balance }).from(foremans).where(eq(foremans.isActive, true)),
    db.select({ id: offices.id, name: offices.name, balance: offices.balance }).from(offices).where(eq(offices.isActive, true)),
    db.select({ id: subcontractors.id, name: subcontractors.name, balance: subcontractors.balance }).from(subcontractors).where(eq(subcontractors.isActive, true))
  ])

  const groups = { master: m, worker: w, foreman: f, office: o, subcontractor: s } as const
  const byType: Record<string, { count: number; totalBalance: number }> = {}
  const all: Array<{ id: number; name: string; type: string; balance: number }> = []

  for (const [type, rows] of Object.entries(groups)) {
    let total = 0
    for (const r of rows) {
      const balance = num(r.balance)
      total += balance
      all.push({ id: Number(r.id), name: r.name, type, balance })
    }
    byType[type] = { count: rows.length, totalBalance: total }
  }

  const debtors = all.filter(c => c.balance > 0)
  const creditors = all.filter(c => c.balance < 0)

  return {
    byType,
    totalBalance: all.reduce((s, c) => s + c.balance, 0),
    debtorsTotal: debtors.length,
    debtors: debtors.sort((a, b) => b.balance - a.balance).slice(0, TOP),
    creditorsTotal: creditors.length,
    creditors: creditors.sort((a, b) => a.balance - b.balance).slice(0, TOP)
  }
}
