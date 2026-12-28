// server/api/boards/folders/[id]/index.get.ts
/**
 * 📁 GET /api/boards/folders/:id — папка досок по ID (с количеством досок).
 *
 * @returns { folder: BoardFolderDto }
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { getFolder } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID папки досок')
  const folder = await getFolder(id)
  return { folder }
})
