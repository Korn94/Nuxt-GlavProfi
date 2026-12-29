// server/api/boards/[id]/subscribers/[userId].delete.ts
/**
 * 👥 DELETE /api/boards/:id/subscribers/:userId — убрать подписчика
 * (панель настроек доски).
 *
 * @returns BoardSubscriberRemoveResponse { total }
 *   Идемпотентно: отсутствие подписки не ошибка.
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts →
 * '/api/boards/[id]/subscribers/[userId]'). Отписаться от себя можно и
 * колокольчиком — PUT /api/boards/:id/subscription (право boards:view).
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { removeBoardSubscriber } from '../../../../services/boards/subscribers'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const userId = parseBoardParam(event, 'userId', 'ID пользователя')
  return removeBoardSubscriber(boardId, userId)
})
