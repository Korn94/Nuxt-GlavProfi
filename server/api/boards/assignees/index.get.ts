// server/api/boards/assignees/index.get.ts
/**
 * 👥 GET /api/boards/assignees — справочник исполнителей для выбора в задачах.
 *
 * Отдаёт активных пользователей (не заблокированы, не удалены, не партнёры).
 * Отдельный эндпоинт нужен потому, что `/api/users` требует право `users:view`,
 * а назначать исполнителей может любой, у кого есть доступ к доскам.
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards/assignees')
 *
 * @returns { assignees: BoardAssigneeDto[] } — { id, name, login, role }
 */
import { defineApi } from '../../../utils/defineApi'
import { listAssignees } from '../../../services/boards/service'

export default defineApi(async () => {
  const assignees = await listAssignees()
  return { assignees }
})
