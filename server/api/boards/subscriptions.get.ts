// server/api/boards/subscriptions.get.ts
/**
 * 🔔 GET /api/boards/subscriptions — «Мои подписки»: доски, на которые
 * подписан текущий пользователь (карточка в личных настройках кабинета).
 *
 * @returns BoardSubscriptionsResponse { items: BoardSubscriptionDto[] }
 *   items — доска (id, название), папка (id, название) и дата подписки.
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts →
 * '/api/boards/subscriptions'). Только СВОИ подписки: userId из JWT.
 * ⚠️ Маска точнее '/api/boards/[id]' (9 против 8 по patternSpecificity),
 * но правило в PROTECTED_PATHS прописано явно.
 */
import { defineApi } from '../../utils/defineApi'
import { requireBoardUser } from '../../utils/boardsHttp'
import { listMyBoardSubscriptions } from '../../services/boards/subscribers'

export default defineApi(async (event) => {
  const user = requireBoardUser(event)
  const items = await listMyBoardSubscriptions(user.id)
  return { items }
})
