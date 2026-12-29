// server/api/boards/[id]/snapshot.get.ts
/**
 * 🧩 GET /api/boards/:id/snapshot — агрегат страницы канбана.
 *
 * Отдаётся одним запросом: доска + колонки + задачи с подзадачами (4 выборки, без N+1).
 * Именно этот эндпоинт перечитывает клиент после события `board:changed`.
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns BoardSnapshotDto — { board, columns, tasks: BoardTaskWithSubtasksDto[] }
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardParam, requireBoardUser } from '../../../utils/boardsHttp'
import { getBoardSnapshot } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  // viewerId — для флагов подписки текущего пользователя в BoardDto
  const user = requireBoardUser(event)
  return getBoardSnapshot(boardId, user.id)
})
