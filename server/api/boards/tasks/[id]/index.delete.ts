// server/api/boards/tasks/[id]/index.delete.ts
/**
 * ✅ DELETE /api/boards/tasks/:id — удаление задачи.
 * ⚠️ Каскадно удаляются подзадачи и комментарии задачи.
 *
 * ⚠️ Доступ: право boards:delete (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { success: true }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { deleteTask } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID задачи')
  await deleteTask(id)
  return { success: true }
})
