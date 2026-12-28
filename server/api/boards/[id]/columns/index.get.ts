// server/api/boards/[id]/columns/index.get.ts
/**
 * 🧱 GET /api/boards/:id/columns — колонки доски (по порядку).
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { columns: BoardColumnDto[] }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { listColumns } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const columns = await listColumns(boardId)
  return { columns }
})
