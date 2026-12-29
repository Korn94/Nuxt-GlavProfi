// server/api/boards/tasks/[id]/index.put.ts
/**
 * ✅ PUT /api/boards/tasks/:id — частичное обновление задачи.
 * Смена `columnId` переносит задачу в конец новой колонки и синхронизирует `completedDate`.
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardTaskUpdateSchema
 * @returns { task: BoardTaskDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { BoardTaskUpdateSchema } from 'shared/types/boards'
import { updateTask } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID задачи')
  const input = await parseBoardBody(event, BoardTaskUpdateSchema)
  const user = requireBoardUser(event)
  const task = await updateTask(id, input, user)
  return { task }
})
