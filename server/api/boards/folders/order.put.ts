// server/api/boards/folders/order.put.ts
/**
 * 📁 PUT /api/boards/folders/order — порядок папок досок (drag & drop).
 *
 * ⚠️ Доступ: право boards:special (см. server/middleware/auth.ts → '/api/boards/folders/order')
 *
 * @body BoardFolderReorderSchema (items: [{ id, order }])
 * @returns { success: true }
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardBody } from '../../../utils/boardsHttp'
import { BoardFolderReorderSchema } from 'shared/types/boards'
import { reorderFolders } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const input = await parseBoardBody(event, BoardFolderReorderSchema)
  await reorderFolders(input.items)
  return { success: true }
})
