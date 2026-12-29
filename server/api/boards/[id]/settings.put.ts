// server/api/boards/[id]/settings.put.ts
/**
 * ⚙️ PUT /api/boards/:id/settings — частичное обновление настроек доски.
 *
 * Тело — патч (BoardSettingsPatchSchema):
 *   { notifications?: { onAssign?: boolean | null, … } | null,
 *     subscriptions?: { … } | null,
 *     behavior?: { … } | null }
 * Семантика: ключа нет — не менять, null у ключа/секции — сбросить к дефолту,
 * значение — установить. Неизвестные ключи zod отбрасывает.
 *
 * ⚠️ Метод именно PUT, а не PATCH: CORS-правило `/api/**` в nuxt.config.ts
 * разрешает только GET, POST, PUT, DELETE, OPTIONS.
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards/[id]/settings')
 *
 * @body BoardSettingsPatch
 * @returns { settings: BoardSettings }
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardBody, parseBoardParam } from '../../../utils/boardsHttp'
import { BoardSettingsPatchSchema } from 'shared/types/boardSettings'
import { patchBoardSettings } from '../../../services/boards/service'

export default defineApi(async (event) => {
  const id = parseBoardParam(event, 'id', 'ID доски')
  const patch = await parseBoardBody(event, BoardSettingsPatchSchema)
  const settings = await patchBoardSettings(id, patch)
  return { settings }
})
