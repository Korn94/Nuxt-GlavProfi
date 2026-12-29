// server/utils/adminDashboard/tasks.ts
/**
 * Сводка по задачам досок (boards_tasks): открытые, просроченные, назначенные на пользователя.
 *
 * v2: положение задачи определяется колонкой (`boards_tasks.column_id`), а завершённость —
 * типом колонки (`board_columns.kind === 'done'`). Поле `status` больше не источник правды.
 * Задачи без колонки (колонку удалили / не назначена) считаем открытыми.
 *
 * Исполнители — в `boards_task_assignees` (их может быть несколько на задачу);
 * `boards_tasks.assigned_to` — только зеркало первого исполнителя.
 */
import { and, eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { boardColumns, boardTaskAssignees, boardsTasks } from '../../db/schema'
import { num } from './shared'

export async function getTasks(userId: number) {
  // Открытая задача = не в финальной колонке (или колонка не задана)
  const open = sql`COALESCE(${boardColumns.kind}, 'todo') <> 'done'`
  const overdueCond = and(
    open,
    sql`${boardsTasks.dueDate} IS NOT NULL`,
    sql`${boardsTasks.dueDate} < NOW()`
  )

  // ⚠️ В сыром SQL подставляем таблицу из схемы (`boardTaskAssignees` →
  // `boards_task_assignees`), а не строку: раньше здесь было написано
  // `board_task_assignees` (без «s» после board) → MySQL падал с
  // «Table doesn't exist» и весь GET /api/dashboard/admin отвечал 500.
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
      .where(
        and(
          open,
          sql`EXISTS (SELECT 1 FROM ${boardTaskAssignees} bta WHERE bta.task_id = ${boardsTasks.id} AND bta.user_id = ${userId})`
        )
      ),
    db
      .select({
        id: boardsTasks.id,
        title: boardsTasks.title,
        dueDate: boardsTasks.dueDate,
        priority: boardsTasks.priority,
        // Все исполнители задачи одной строкой: «Иван, Пётр» (пусто → null)
        assigneeName: sql<string | null>`(
          SELECT GROUP_CONCAT(DISTINCT u.name ORDER BY u.name SEPARATOR ', ')
          FROM ${boardTaskAssignees} bta
          JOIN users u ON u.id = bta.user_id
          WHERE bta.task_id = ${boardsTasks.id}
        )`
      })
      .from(boardsTasks)
      .leftJoin(boardColumns, eq(boardsTasks.columnId, boardColumns.id))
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
