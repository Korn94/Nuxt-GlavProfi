// server/api/boards/[id]/tasks/order.put.ts
/**
 * ✅ PUT /api/boards/:id/tasks/order — порядок задач и перенос между колонками (drag & drop).
 * `completedDate` синхронизируется с типом колонки (`kind === 'done'`).
 *
 * ⚠️ Доступ: право boards:special (см. server/middleware/auth.ts → '/api/boards/[id]/tasks/order')
 *
 * @body BoardTaskReorderSchema (items: [{ id, columnId, order }])
 * @returns { tasks: BoardTaskDto[] }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { BoardTaskReorderSchema } from 'shared/types/boards'
import { reorderTasks } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const input = await parseBoardBody(event, BoardTaskReorderSchema)
  const user = requireBoardUser(event)
  const tasks = await reorderTasks(boardId, input, user)
  return { tasks }
})
