// server/api/boards/index.get.ts
/**
 * 📋 GET /api/boards — список досок (всех или одной папки).
 *
 * @query folderId?  ID папки досок (если передан — только доски этой папки)
 * @returns { boards: BoardDto[] }
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 */
import { defineApi } from '../../utils/defineApi'
import { parseBoardQueryId } from '../../utils/boardsHttp'
import { listBoards } from '../../services/boards/service'

export default defineApi(async (event) => {
  const folderId = parseBoardQueryId(event, 'folderId', 'ID папки досок')
  const boards = await listBoards(folderId)
  return { boards }
})
