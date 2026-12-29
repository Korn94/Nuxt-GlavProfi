// server/api/boards/[id]/columns/[columnId]/index.put.ts
/**
 * 🧱 PUT /api/boards/:id/columns/:columnId — частичное обновление колонки.
 * Смена `kind` синхронизирует `completedDate` задач колонки (done ↔ не done).
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardColumnUpdateSchema (name?, kind?, order?)
 * @returns { column: BoardColumnDto }
 */
import { defineApi } from '../../../../../utils/defineApi'
import {
  parseBoardBody,
  parseBoardParam,
  requireBoardUser
} from '../../../../../utils/boardsHttp'
import { BoardColumnUpdateSchema } from 'shared/types/boards'
import { updateColumn } from '../../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const columnId = parseBoardParam(event, 'columnId', 'ID колонки')
  const input = await parseBoardBody(event, BoardColumnUpdateSchema)
  const user = requireBoardUser(event)
  const column = await updateColumn(boardId, columnId, input, user)
  return { column }
})
