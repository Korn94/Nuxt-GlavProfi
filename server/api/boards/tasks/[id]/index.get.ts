// server/api/boards/tasks/[id]/index.get.ts
/**
 * ✅ GET /api/boards/tasks/:id — задача с подзадачами.
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { task: BoardTaskWithSubtasksDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { getTask } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID задачи')
  const task = await getTask(id)
  return { task }
})
