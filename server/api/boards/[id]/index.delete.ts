// server/api/boards/[id]/index.delete.ts
/**
 * 🗂️ DELETE /api/boards/:id — удаление доски.
 * ⚠️ Каскадно удаляются колонки, задачи, подзадачи и комментарии доски.
 *
 * ⚠️ Доступ: право boards:delete (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { success: true }
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardParam } from '../../../utils/boardsHttp'
import { deleteBoard } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID доски')
  await deleteBoard(id)
  return { success: true }
})
