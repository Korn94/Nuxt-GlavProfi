// server/api/boards/comments/[id]/index.put.ts
/**
 * 💬 PUT /api/boards/comments/:id — редактирование комментария.
 * ⚠️ Свой комментарий может редактировать автор, чужой — только администратор (403).
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardCommentUpdateSchema (comment)
 * @returns { comment: BoardCommentDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { isBoardAdmin, parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { BoardCommentUpdateSchema } from 'shared/types/boards'
import { updateComment } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID комментария')
  const input = await parseBoardBody(event, BoardCommentUpdateSchema)
  const user = requireBoardUser(event)
  const comment = await updateComment(id, user.id, isBoardAdmin(user), input)
  return { comment }
})
