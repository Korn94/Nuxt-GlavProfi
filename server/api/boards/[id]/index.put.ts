// server/api/boards/[id]/index.put.ts
/**
 * 🗂️ PUT /api/boards/:id — частичное обновление доски (название, описание, папка, объект).
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardUpdateSchema
 * @returns { board: BoardDto }
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../utils/boardsHttp'
import { BoardUpdateSchema } from 'shared/types/boards'
import { updateBoard } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID доски')
  const input = await parseBoardBody(event, BoardUpdateSchema)
  const user = requireBoardUser(event)
  const board = await updateBoard(id, input, user)
  return { board }
})
