// server/api/boards/[id]/subscribers/index.post.ts
/**
 * 👥 POST /api/boards/:id/subscribers — добавить подписчика в настройках доски.
 *
 * @body BoardSubscriberAddSchema { userId: number }
 * @returns BoardSubscriberAddResponse { item: BoardSubscriberDto, total }
 *   Повторное добавление идемпотентно (возвращается текущая запись).
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts →
 * '/api/boards/[id]/subscribers'). Своя подписка — PUT /api/boards/:id/subscription.
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam } from '../../../../utils/boardsHttp'
import { BoardSubscriberAddSchema } from 'shared/types/boardSubscriptions'
import { addBoardSubscriber } from '../../../../services/boards/subscribers'

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const input = await parseBoardBody(event, BoardSubscriberAddSchema)
  return addBoardSubscriber(boardId, input)
})
