// server/api/boards/[id]/tasks/index.get.ts
/**
 * ✅ GET /api/boards/:id/tasks — задачи доски (без подзадач).
 * Для страницы канбана используйте GET /api/boards/:id/snapshot.
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { tasks: BoardTaskDto[] }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { listTasks } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const user = requireBoardUser(event)
  // viewerId — для флага isSubscribed («слежу ли я за задачей»)
  const tasks = await listTasks(boardId, user.id)
  return { tasks }
})
