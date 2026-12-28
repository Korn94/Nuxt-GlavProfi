// server/api/boards/tasks/[id]/comments/index.post.ts
/**
 * 💬 POST /api/boards/tasks/:id/comments — добавить комментарий к задаче.
 * Автор берётся из JWT (event.context.user), а не из тела запроса.
 *
 * ⚠️ Доступ: право boards:create (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardCommentCreateSchema (comment)
 * @returns { comment: BoardCommentDto }
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../../utils/boardsHttp'
import { BoardCommentCreateSchema } from 'shared/types/boards'
import { createComment } from '../../../../../services/boards/service'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const input = await parseBoardBody(event, BoardCommentCreateSchema)
  const user = requireBoardUser(event)
  const comment = await createComment(taskId, user.id, input)
  return { comment }
})
