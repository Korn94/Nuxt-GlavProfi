// server/api/boards/[id]/index.get.ts
/**
 * 🗂️ GET /api/boards/:id — доска по ID (без колонок и задач).
 * Для страницы канбана используйте GET /api/boards/:id/snapshot.
 *
 * @returns { board: BoardDto }
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardParam } from '../../../utils/boardsHttp'
import { getBoard } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID доски')
  const board = await getBoard(id)
  return { board }
})
