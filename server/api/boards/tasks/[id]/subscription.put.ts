// server/api/boards/tasks/[id]/subscription.put.ts
/**
 * 🎯 PUT /api/boards/tasks/:id/subscription — следить / перестать следить
 * за задачей (колокольчик в карточке задачи).
 *
 * @body BoardTaskSubscriptionUpdateSchema { subscribed: boolean }
 * @returns BoardTaskSubscriptionUpdateResponse { subscribed, subscribersCount }
 *
 * Upsert/delete идемпотентны: повторный вызов не падает и не плодит дубли.
 * ⚠️ Доступ: право boards:view — это СВОЯ подписка, userId берётся из JWT
 * (см. server/middleware/auth.ts → '/api/boards/tasks/[id]/subscription').
 * Управление чужими подписями — POST/DELETE /api/boards/tasks/:id/subscribers
 * (право boards:edit).
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { BoardTaskSubscriptionUpdateSchema } from 'shared/types/boardSubscriptions'
import { setTaskSubscription } from '../../../../services/boards/taskSubscribers'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const input = await parseBoardBody(event, BoardTaskSubscriptionUpdateSchema)
  const user = requireBoardUser(event)
  return setTaskSubscription(taskId, user.id, input.subscribed)
})
