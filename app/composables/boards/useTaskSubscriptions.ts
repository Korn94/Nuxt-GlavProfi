// app/composables/boards/useTaskSubscriptions.ts
/**
 * 🎯 «Мои подписки на задачи» — карточка в личных настройках кабинета
 * (`/cabinet/settings/personal`).
 *
 * API:
 * - GET /api/boards/tasks/subscriptions → задачи, за которыми следит пользователь
 *   (id/название задачи, доска, папка, срок, завершённость, дата подписки);
 * - PUT /api/boards/tasks/:id/subscription { subscribed } → перестать следить
 *   (та же ручка, что у колокольчика в карточке задачи).
 *
 * Отписка убирает строку из списка сразу (ответ сервера — источник истины).
 * Ошибку пробрасываем — карточка показывает тост.
 */
import { ref } from 'vue'
import { useApi } from '~/composables/useApi'
import type {
  BoardTaskSubscriptionDto,
  BoardTaskSubscriptionsResponse,
  BoardTaskSubscriptionUpdateResponse
} from 'shared/types/boardSubscriptions'

export function useTaskSubscriptions() {
  const api = useApi()

  const items = ref<BoardTaskSubscriptionDto[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  /** ID задачи, по которой идёт запрос отписки (блокирует кнопку строки) */
  const savingTaskId = ref<number | null>(null)

  /** Загрузить подписки на задачи (один раз, force — перечитать) */
  async function load(force = false): Promise<void> {
    if (loading.value) return
    if (loaded.value && !force) return
    loading.value = true
    try {
      const response = await api.get<BoardTaskSubscriptionsResponse>(
        '/api/boards/tasks/subscriptions'
      )
      items.value = response.items
      loaded.value = true
    } finally {
      loading.value = false
    }
  }

  /** Перестать следить за задачей (строка исчезает из списка) */
  async function unsubscribe(taskId: number): Promise<void> {
    if (savingTaskId.value !== null) return
    savingTaskId.value = taskId
    try {
      await api.put<BoardTaskSubscriptionUpdateResponse>(
        `/api/boards/tasks/${taskId}/subscription`,
        { subscribed: false }
      )
      items.value = items.value.filter(item => item.taskId !== taskId)
    } finally {
      savingTaskId.value = null
    }
  }

  /** Ссылка на задачу в разделе досок (папка + доска + задача в query) */
  function taskLink(task: BoardTaskSubscriptionDto): string {
    return `/cabinet/boards?folder=${task.folderId}&board=${task.boardId}&task=${task.taskId}`
  }

  return { items, loading, loaded, savingTaskId, load, unsubscribe, taskLink }
}
