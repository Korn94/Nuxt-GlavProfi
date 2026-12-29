// server/api/boards/subtasks/[id]/index.put.ts
/**
 * ☑️ PUT /api/boards/subtasks/:id — частичное обновление подзадачи.
 * Отметка выполнения — поле `isCompleted` (проставляется `completedAt`).
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardSubtaskUpdateSchema (title?, description?, isCompleted?)
 * @returns { subtask: BoardSubtaskDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { BoardSubtaskUpdateSchema } from 'shared/types/boards'
import { updateSubtask } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID подзадачи')
  const input = await parseBoardBody(event, BoardSubtaskUpdateSchema)
  const user = requireBoardUser(event)
  const subtask = await updateSubtask(id, input, user)
  return { subtask }
})
