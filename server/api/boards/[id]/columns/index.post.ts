// server/api/boards/[id]/columns/index.post.ts
/**
 * 🧱 POST /api/boards/:id/columns — создание колонки (kind: todo | doing | done).
 *
 * ⚠️ Доступ: право boards:create (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardColumnCreateSchema (name, kind?, order?)
 * @returns { column: BoardColumnDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { BoardColumnCreateSchema } from 'shared/types/boards'
import { createColumn } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const input = await parseBoardBody(event, BoardColumnCreateSchema)
  const user = requireBoardUser(event)
  const column = await createColumn(boardId, input, user)
  return { column }
})
