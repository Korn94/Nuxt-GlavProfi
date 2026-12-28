// server/utils/adminDashboard/tasks.ts
/**
 * Сводка по задачам досок (boards_tasks): открытые, просроченные, назначенные на пользователя.
 *
 * v2: положение задачи определяется колонкой (`boards_tasks.column_id`), а завершённость —
 * типом колонки (`board_columns.kind === 'done'`). Поле `status` больше не источник правды.
 * Задачи без колонки (колонку удалили / не назначена) считаем открытыми.
 */
import { and, eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { boardColumns, boardsTasks, users } from '../../db/schema'
import { num } from './shared'

export async function getTasks(userId: number) {
  // Открытая задача = не в финальной колонке (или колонка не задана)
  const open = sql`COALESCE(${boardColumns.kind}, 'todo') <> 'done'`
  const overdueCond = and(
    open,
    sql`${boardsTasks.dueDate} IS NOT NULL`,
    sql`${boardsTasks.dueDate} < NOW()`
  )

  const [[openRow], [overdueRow], [mineRow], overdueList] = await Promise.all([
    db
      .select({ n: sql<string>`COUNT(*)` })
      .from(boardsTasks)
      .leftJoin(boardColumns, eq(boardsTasks.columnId, boardColumns.id))
      .where(open),
    db
      .select({ n: sql<string>`COUNT(*)` })
      .from(boardsTasks)
      .leftJoin(boardColumns, eq(boardsTasks.columnId, boardColumns.id))
      .where(overdueCond),
    db
      .select({ n: sql<string>`COUNT(*)` })
      .from(boardsTasks)
      .leftJoin(boardColumns, eq(boardsTasks.columnId, boardColumns.id))
      .where(and(open, eq(boardsTasks.assignedTo, userId))),
    db
      .select({
        id: boardsTasks.id,
        title: boardsTasks.title,
        dueDate: boardsTasks.dueDate,
        priority: boardsTasks.priority,
        assigneeName: users.name
      })
      .from(boardsTasks)
      .leftJoin(boardColumns, eq(boardsTasks.columnId, boardColumns.id))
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
