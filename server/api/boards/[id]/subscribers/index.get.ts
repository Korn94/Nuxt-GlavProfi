// server/api/boards/[id]/subscribers/index.get.ts
/**
 * 👥 GET /api/boards/:id/subscribers — подписчики доски (панель настроек доски).
 *
 * @returns BoardSubscribersResponse { items: BoardSubscriberDto[], total }
 *   items — пользователи, подписанные на события доски (source: manual | auto).
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts →
 * '/api/boards/[id]/subscribers').
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam } from '../../../../utils/boardsHttp'
import { listBoardSubscribers } from '../../../../services/boards/subscribers'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  return listBoardSubscribers(boardId)
})
