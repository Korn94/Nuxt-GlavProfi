// server/api/boards/tasks/subscriptions.get.ts
/**
 * 🎯 GET /api/boards/tasks/subscriptions — «Мои подписки на задачи»: задачи,
 * за которыми следит текущий пользователь (карточка в личных настройках).
 *
 * @returns BoardTaskSubscriptionsResponse { items: BoardTaskSubscriptionDto[] }
 *   items — задача (id, название, срок, завершена), доска и папка (для deep-link)
 *   и дата подписки.
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts →
 * '/api/boards/tasks/subscriptions'). Только СВОИ подписки: userId из JWT.
 * ⚠️ Маска точнее '/api/boards/tasks/[id]' (статический сегмент длиннее),
 * но правило в PROTECTED_PATHS прописано явно.
 */
import { defineApi } from '../../../utils/defineApi'
import { requireBoardUser } from '../../../utils/boardsHttp'
import { listMyTaskSubscriptions } from '../../../services/boards/taskSubscribers'

export default defineApi(async (event) => {
  const user = requireBoardUser(event)
  const items = await listMyTaskSubscriptions(user.id)
  return { items }
})
