// server/api/boards/tasks/[id]/subscribers/[userId].delete.ts
/**
 * 🎯 DELETE /api/boards/tasks/:id/subscribers/:userId — убрать подписчика задачи.
 *
 * @returns BoardTaskSubscriberRemoveResponse { total }
 *   Идемпотентно: отсутствие подписки не ошибка.
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts →
 * '/api/boards/tasks/[id]/subscribers/[userId]'). Отписаться от себя можно и
 * колокольчиком — PUT /api/boards/tasks/:id/subscription (право boards:view).
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardParam } from '../../../../../utils/boardsHttp'
import { removeTaskSubscriber } from '../../../../../services/boards/taskSubscribers'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const userId = parseBoardParam(event, 'userId', 'ID пользователя')
  return removeTaskSubscriber(taskId, userId)
})
