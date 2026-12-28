// server/api/boards/[id]/columns/[columnId]/index.delete.ts
/**
 * 🧱 DELETE /api/boards/:id/columns/:columnId — удаление колонки.
 * ⚠️ Колонку с задачами удалить нельзя (409) — сначала перенесите задачи.
 *
 * ⚠️ Доступ: право boards:delete (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { success: true }
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardParam } from '../../../../../utils/boardsHttp'
import { deleteColumn } from '../../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const columnId = parseBoardParam(event, 'columnId', 'ID колонки')
  await deleteColumn(boardId, columnId)
  return { success: true }
})
