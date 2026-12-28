// server/api/boards/folders/index.get.ts
/**
 * 📁 GET /api/boards/folders — все папки досок (с количеством досок).
 *
 * @returns { folders: BoardFolderDto[] }
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 */
import { defineApi } from '../../../utils/defineApi'
import { listFolders } from '../../../services/boards/service'

export default defineApi(async () => {
  const folders = await listFolders()
  return { folders }
})
