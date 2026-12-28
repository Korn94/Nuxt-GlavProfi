// server/api/boards/folders/[id]/index.delete.ts
/**
 * 📁 DELETE /api/boards/folders/:id — удаление папки досок.
 * ⚠️ Каскадно удаляются все доски папки (и их колонки/задачи/подзадачи/комментарии).
 *
 * ⚠️ Доступ: право boards:delete (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { success: true }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { deleteFolder } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID папки досок')
  await deleteFolder(id)
  return { success: true }
})
