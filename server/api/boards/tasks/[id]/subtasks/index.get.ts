// server/api/boards/tasks/[id]/subtasks/index.get.ts
/**
 * ☑️ GET /api/boards/tasks/:id/subtasks — подзадачи задачи (плоский список).
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { subtasks: BoardSubtaskDto[] }
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardParam } from '../../../../../utils/boardsHttp'
import { listSubtasks } from '../../../../../services/boards/service'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const subtasks = await listSubtasks(taskId)
  return { subtasks }
})
