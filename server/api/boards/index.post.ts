// server/api/boards/index.post.ts
/**
 * 📋 POST /api/boards — создание доски в папке.
 *
 * ⚠️ Доступ: право boards:create (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardCreateSchema (name, description?, folderId, objectId?)
 * @returns { board: BoardDto }
 */
import { defineApi } from '../../utils/defineApi'
import { parseBoardBody, requireBoardUser } from '../../utils/boardsHttp'
import { BoardCreateSchema } from 'shared/types/boards'
import { createBoard } from '../../services/boards/service'

export default defineApi(async (event) => {
  const input = await parseBoardBody(event, BoardCreateSchema)
  const user = requireBoardUser(event)
  const board = await createBoard(input, user.id)
  return { board }
})
