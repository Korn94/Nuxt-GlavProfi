// server/api/boards/[id]/subscription.put.ts
/**
 * 🔔 PUT /api/boards/:id/subscription — подписаться / отписаться от доски
 * (колокольчик в шапке доски, как на YouTube).
 *
 * @body BoardSubscriptionUpdateSchema { subscribed: boolean }
 * @returns BoardSubscriptionUpdateResponse { subscribed, subscribersCount }
 *
 * Upsert/delete идемпотентны: повторный вызов не падает и не плодит дубли.
 * ⚠️ Доступ: право boards:view — это СВОЯ подписка, userId берётся из JWT
 * (см. server/middleware/auth.ts → '/api/boards/[id]/subscription').
 * Управление чужими подписками — POST/DELETE /api/boards/:id/subscribers
 * (право boards:edit).
 */
import { defineApi } from '../../../utils/defineApi'
import { parseBoardBody, parseBoardParam, requireBoardUser } from '../../../utils/boardsHttp'
import { BoardSubscriptionUpdateSchema } from 'shared/types/boardSubscriptions'
import { setBoardSubscription } from '../../../services/boards/subscribers'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const input = await parseBoardBody(event, BoardSubscriptionUpdateSchema)
  const user = requireBoardUser(event)
  return setBoardSubscription(boardId, user.id, input.subscribed)
})
