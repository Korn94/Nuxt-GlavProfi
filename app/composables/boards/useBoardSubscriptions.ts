// app/composables/boards/useBoardSubscriptions.ts
/**
 * 🔔 «Мои подписки» на доски — карточка в личных настройках кабинета
 * (`/cabinet/settings/personal`).
 *
 * API:
 * - GET /api/boards/subscriptions → доски, на которые подписан пользователь
 *   (id/название доски, папка, дата подписки);
 * - PUT /api/boards/:id/subscription { subscribed } → отписаться (та же ручка,
 *   что у колокольчика в шапке доски).
 *
 * Отписка убирает строку из списка сразу (ответ сервера — источник истины).
 * Ошибку пробрасываем — карточка показывает тост.
 */
import { ref } from 'vue'
import { useApi } from '~/composables/useApi'
import type {
  BoardSubscriptionDto,
  BoardSubscriptionsResponse,
  BoardSubscriptionUpdateResponse
} from 'shared/types/boardSubscriptions'

export function useBoardSubscriptions() {
  const api = useApi()

  const items = ref<BoardSubscriptionDto[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  /** ID доски, по которой идёт запрос отписки (блокирует кнопку строки) */
  const savingBoardId = ref<number | null>(null)

  /** Загрузить подписки (один раз, force — перечитать) */
  async function load(force = false): Promise<void> {
    if (loading.value) return
    if (loaded.value && !force) return
    loading.value = true
    try {
      const response = await api.get<BoardSubscriptionsResponse>('/api/boards/subscriptions')
      items.value = response.items
      loaded.value = true
    } finally {
      loading.value = false
    }
  }

  /** Отписаться от доски (строка исчезает из списка) */
  async function unsubscribe(boardId: number): Promise<void> {
    if (savingBoardId.value !== null) return
    savingBoardId.value = boardId
    try {
      await api.put<BoardSubscriptionUpdateResponse>(`/api/boards/${boardId}/subscription`, {
        subscribed: false
      })
      items.value = items.value.filter(item => item.boardId !== boardId)
    } finally {
      savingBoardId.value = null
    }
  }

  /** Ссылка на доску в разделе досок (папка + доска в query) */
  function boardLink(board: BoardSubscriptionDto): string {
    return `/cabinet/boards?folder=${board.folderId}&board=${board.boardId}`
  }

  return { items, loading, loaded, savingBoardId, load, unsubscribe, boardLink }
}
