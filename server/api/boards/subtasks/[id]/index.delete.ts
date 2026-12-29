// server/api/boards/subtasks/[id]/index.delete.ts
/**
 * ☑️ DELETE /api/boards/subtasks/:id — удаление подзадачи.
 *
 * ⚠️ Доступ: право boards:delete (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { success: true }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { deleteSubtask } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID подзадачи')
  const user = requireBoardUser(event)
  await deleteSubtask(id, user)
  return { success: true }
})
