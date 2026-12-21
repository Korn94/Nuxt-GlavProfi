// server/utils/adminDashboard/tasks.ts
/**
 * Сводка по задачам досок (boards_tasks): открытые, просроченные, назначенные на пользователя.
 */
import { and, eq, notInArray, sql } from 'drizzle-orm'
import { db } from '../../db'
import { boardsTasks, users } from '../../db/schema'
import { num } from './shared'

export async function getTasks(userId: number) {
  const open = notInArray(boardsTasks.status, ['done', 'cancelled'])
  const overdueCond = and(
    open,
    sql`${boardsTasks.dueDate} IS NOT NULL`,
    sql`${boardsTasks.dueDate} < NOW()`
  )

  const [[openRow], [overdueRow], [mineRow], overdueList] = await Promise.all([
    db.select({ n: sql<string>`COUNT(*)` }).from(boardsTasks).where(open),
    db.select({ n: sql<string>`COUNT(*)` }).from(boardsTasks).where(overdueCond),
    db.select({ n: sql<string>`COUNT(*)` }).from(boardsTasks).where(and(open, eq(boardsTasks.assignedTo, userId))),
    db.select({
      id: boardsTasks.id,
      title: boardsTasks.title,
      dueDate: boardsTasks.dueDate,
      priority: boardsTasks.priority,
      assigneeName: users.name
    })
      .from(boardsTasks)
      .leftJoin(users, eq(boardsTasks.assignedTo, users.id))
      .where(overdueCond)
      .orderBy(boardsTasks.dueDate)
      .limit(5)
  ])

  return {
    open: num(openRow?.n),
    overdue: num(overdueRow?.n),
    mine: num(mineRow?.n),
    overdueList
  }
}
