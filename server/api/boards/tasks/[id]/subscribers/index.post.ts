// server/api/boards/tasks/[id]/subscribers/index.post.ts
/**
 * 🎯 POST /api/boards/tasks/:id/subscribers — добавить подписчика задачи.
 *
 * @body BoardTaskSubscriberAddSchema { userId: number }
 * @returns BoardTaskSubscriberAddResponse { item: BoardTaskSubscriberDto, total }
 *   Повторное добавление идемпотентно (возвращается текущая запись).
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts →
 * '/api/boards/tasks/[id]/subscribers'). Своя подписка —
 * PUT /api/boards/tasks/:id/subscription.
 */
import { defineApi } from '../../../../../utils/defineApi'
import { parseBoardBody, parseBoardParam } from '../../../../../utils/boardsHttp'
import { BoardTaskSubscriberAddSchema } from 'shared/types/boardSubscriptions'
import { addTaskSubscriber } from '../../../../../services/boards/taskSubscribers'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const input = await parseBoardBody(event, BoardTaskSubscriberAddSchema)
  return addTaskSubscriber(taskId, input)
})
