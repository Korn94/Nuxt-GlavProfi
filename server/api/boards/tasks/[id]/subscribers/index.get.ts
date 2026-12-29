// server/api/boards/tasks/[id]/subscribers/index.get.ts
/**
 * 🎯 GET /api/boards/tasks/:id/subscribers — подписчики задачи.
 *
 * @returns BoardTaskSubscribersResponse { items: BoardTaskSubscriberDto[], total }
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts →
 * '/api/boards/tasks/[id]/subscribers').
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardParam } from '../../../../../utils/boardsHttp'
import { listTaskSubscribers } from '../../../../../services/boards/taskSubscribers'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  return listTaskSubscribers(taskId)
})
