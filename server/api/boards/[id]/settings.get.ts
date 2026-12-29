// server/api/boards/[id]/settings.get.ts
/**
 * ⚙️ GET /api/boards/:id/settings — индивидуальные настройки доски.
 *
 * Возвращает ЭФФЕКТИВНЫЕ настройки: дефолты + сохранённые переопределения
 * (реестр — shared/types/boardSettings.ts).
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards/[id]/settings')
 *
 * @returns { settings: BoardSettings }
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardParam } from '../../../utils/boardsHttp'
import { getBoardSettings } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID доски')
  const settings = await getBoardSettings(id)
  return { settings }
})
