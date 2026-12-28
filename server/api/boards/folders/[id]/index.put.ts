// server/api/boards/folders/[id]/index.put.ts
/**
 * 📁 PUT /api/boards/folders/:id — частичное обновление папки досок.
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardFolderUpdateSchema (name?, description?, category?)
 * @returns { folder: BoardFolderDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam } from '../../../../utils/boardsHttp'
import { BoardFolderUpdateSchema } from 'shared/types/boards'
import { updateFolder } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID папки досок')
  const input = await parseBoardBody(event, BoardFolderUpdateSchema)
  const folder = await updateFolder(id, input)
  return { folder }
})
