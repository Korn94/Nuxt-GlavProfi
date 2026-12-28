// server/api/boards/[id]/tasks/index.post.ts
/**
 * ✅ POST /api/boards/:id/tasks — создание задачи в колонке.
 * Если колонка финальная (`kind: 'done'`), сразу выставляется `completedDate`.
 *
 * ⚠️ Доступ: право boards:create (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardTaskCreateSchema (title, columnId, description?, priority?, assignedTo?, startDate?, dueDate?)
 * @returns { task: BoardTaskDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { BoardTaskCreateSchema } from 'shared/types/boards'
import { createTask } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const input = await parseBoardBody(event, BoardTaskCreateSchema)
  const user = requireBoardUser(event)
  const task = await createTask(boardId, input, user.id)
  return { task }
})
