// server/api/boards/folders/[id]/boards.get.ts
/**
 * 📁 GET /api/boards/folders/:id/boards — доски одной папки.
 *
 * @returns { boards: BoardDto[] }
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { listBoards } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const folderId = parseBoardParam(event, 'id', 'ID папки досок')
  const boards = await listBoards(folderId)
  return { boards }
})
