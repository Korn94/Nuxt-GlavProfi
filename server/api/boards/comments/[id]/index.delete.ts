// server/api/boards/comments/[id]/index.delete.ts
/**
 * 💬 DELETE /api/boards/comments/:id — удаление комментария.
 * ⚠️ Свой комментарий может удалить автор, чужой — только администратор (403).
 *
 * ⚠️ Доступ: право boards:delete (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { success: true }
 */
import { defineApi } from '../../../../utils/defineApi'
import { isBoardAdmin, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { deleteComment } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID комментария')
  const user = requireBoardUser(event)
  await deleteComment(id, user.id, isBoardAdmin(user))
  return { success: true }
})
