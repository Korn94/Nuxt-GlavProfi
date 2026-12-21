// server/api/works/daily-work/rates/index.get.ts
/**
 * Назначение: Список мастеров и рабочих для управления подневными ставками.
 * ⚠️ Доступ: право `daily-work.special` (проверяется в мидлваре).
 *
 * Баланс отдаётся только при финансовой роли (иначе null).
 *
 * @returns { Array<{ type: 'master'|'worker', id: number, name: string, dailyRate: number, balance: number | null }> }
 */

import { defineEventHandler } from 'h3'
import { db } from '../../../../db'
import { masters, workers } from '../../../../db/schema'
import { eq } from 'drizzle-orm'
import { eventCanSeeAllFinances } from '../../../../utils/financeAccess'

interface DailyRateRow {
  type: 'master' | 'worker'
  id: number
  name: string
  dailyRate: number
  balance: number | null
}

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const canSeeBalance = eventCanSeeAllFinances(event)

  const [mastersList, workersList] = await Promise.all([
    db
      .select({
        id: masters.id,
        name: masters.name,
        dailyRate: masters.dailyRate,
        balance: masters.balance
      })
      .from(masters)
      .where(eq(masters.isActive, true)),
    db
      .select({
        id: workers.id,
        name: workers.name,
        dailyRate: workers.dailyRate,
        balance: workers.balance
      })
      .from(workers)
      .where(eq(workers.isActive, true))
  ])

  const toRow = (
    row: { id: number; name: string; dailyRate: unknown; balance: unknown },
    type: 'master' | 'worker'
  ): DailyRateRow => ({
    type,
    id: Number(row.id),
    name: row.name,
    dailyRate: Number(row.dailyRate ?? 0),
    balance: canSeeBalance ? Number(row.balance ?? 0) : null
  })

  return [
    ...mastersList.map(row => toRow(row, 'master')),
    ...workersList.map(row => toRow(row, 'worker'))
  ]
})
