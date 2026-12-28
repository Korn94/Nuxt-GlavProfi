// server/api/boards/tasks/[id]/subtasks/order.put.ts
/**
 * ☑️ PUT /api/boards/tasks/:id/subtasks/order — порядок подзадач внутри задачи.
 *
 * ⚠️ Доступ: право boards:special (см. server/middleware/auth.ts → '/api/boards/tasks/[id]/subtasks/order')
 *
 * @body BoardSubtaskReorderSchema (items: [{ id, order }])
 * @returns { subtasks: BoardSubtaskDto[] }
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam } from '../../../../../utils/boardsHttp'
import { BoardSubtaskReorderSchema } from 'shared/types/boards'
import { reorderSubtasks } from '../../../../../services/boards/service'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const input = await parseBoardBody(event, BoardSubtaskReorderSchema)
  const subtasks = await reorderSubtasks(taskId, input)
  return { subtasks }
})
