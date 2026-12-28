// server/api/boards/tasks/[id]/comments/index.get.ts
/**
 * 💬 GET /api/boards/tasks/:id/comments — комментарии задачи (с автором).
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { comments: BoardCommentDto[] }
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardParam } from '../../../../../utils/boardsHttp'
import { listComments } from '../../../../../services/boards/service'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const comments = await listComments(taskId)
  return { comments }
})
