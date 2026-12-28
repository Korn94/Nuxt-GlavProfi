// server/api/boards/[id]/columns/order.put.ts
/**
 * 🧱 PUT /api/boards/:id/columns/order — порядок колонок (drag & drop).
 *
 * ⚠️ Доступ: право boards:special (см. server/middleware/auth.ts → '/api/boards/[id]/columns/order')
 *
 * @body BoardColumnReorderSchema (items: [{ id, order }])
 * @returns { columns: BoardColumnDto[] }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam } from '../../../../utils/boardsHttp'
import { BoardColumnReorderSchema } from 'shared/types/boards'
import { reorderColumns } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const input = await parseBoardBody(event, BoardColumnReorderSchema)
  const columns = await reorderColumns(boardId, input)
  return { columns }
})
