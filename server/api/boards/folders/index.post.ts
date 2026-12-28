// server/api/boards/folders/index.post.ts
/**
 * 📁 POST /api/boards/folders — создание папки досок.
 *
 * ⚠️ Доступ: право boards:create (см. server/middleware/auth.ts → '/api/boards')
 *
 * @body BoardFolderCreateSchema (name, description?, category: 'objects' | 'general')
 * @returns { folder: BoardFolderDto }
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardBody, requireBoardUser } from '../../../utils/boardsHttp'
import { BoardFolderCreateSchema } from 'shared/types/boards'
import { createFolder } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const input = await parseBoardBody(event, BoardFolderCreateSchema)
  const user = requireBoardUser(event)
  const folder = await createFolder(input, user.id)
  return { folder }
})
