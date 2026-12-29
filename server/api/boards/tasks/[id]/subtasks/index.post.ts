// server/api/boards/tasks/[id]/subtasks/index.post.ts
/**
 * ☑️ POST /api/boards/tasks/:id/subtasks — создание плоской подзадачи.
 *
 * ⚠️ Доступ: право boards:create (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardSubtaskCreateSchema (title, description?)
 * @returns { subtask: BoardSubtaskDto }
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../../utils/boardsHttp'
import { BoardSubtaskCreateSchema } from 'shared/types/boards'
import { createSubtask } from '../../../../../services/boards/service'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const input = await parseBoardBody(event, BoardSubtaskCreateSchema)
  const user = requireBoardUser(event)
  const subtask = await createSubtask(taskId, input, user)
  return { subtask }
})
