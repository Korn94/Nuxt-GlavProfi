// app/composables/notifications/useNotificationPrefs.ts
/**
 * ⚙️ Настройки уведомлений кабинета (таблица `user_notification_prefs`).
 *
 * API: GET /api/notifications/prefs → сохранённые переопределения (все scope);
 *      PUT /api/notifications/prefs → включить/выключить тип
 *      (scope: 'global' | 'board:<id>' | 'task:<id>').
 *
 * UI переключает:
 * - глобальные настройки (`scope: 'global'`) — карточка «Уведомления кабинета»;
 * - тонкие настройки по доске (`scope: 'board:<id>'`) — карточка «Подписки на доски»;
 * - тонкие настройки по задаче (`scope: 'task:<id>'`) — карточка «Подписки на задачи».
 * Отсутствующая строка = значение по умолчанию категории
 * (`NOTIFICATION_CATEGORY_META[category].defaultEnabled`); эффективное значение
 * считается общей логикой `resolveNotificationPreference`
 * (task > board > global, точный тип > '*') — так же, как на сервере.
 */
import { ref } from 'vue'
import { useApi } from '~/composables/useApi'
import {
  getToggleableNotificationTypes,
  type NotificationCategory
} from 'shared/constants/notifications'
import {
  parseNotificationScope,
  resolveNotificationPreference
} from 'shared/utils/notificationPrefs'
import type { NotificationPrefDto, NotificationPrefsResponse } from 'shared/types/notifications'

export function useNotificationPrefs() {
  const api = useApi()

  const prefs = ref<NotificationPrefDto[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  /** Ключ сохраняемой настройки `scope:category:type` (блокирует тумблер) */
  const savingKey = ref<string | null>(null)

  function prefKey(scope: string, category: string, type: string): string {
    return `${scope}:${category}:${type}`
  }

  /** Загрузить сохранённые переопределения (один раз, force — перечитать) */
  async function load(force = false): Promise<void> {
    if (loading.value) return
    if (loaded.value && !force) return
    loading.value = true
    try {
      const response = await api.get<NotificationPrefsResponse>('/api/notifications/prefs')
      prefs.value = response.items
      loaded.value = true
    } finally {
      loading.value = false
    }
  }

  /**
   * Контекст разрешения для области `scope`:
   * - `global` → пустой контекст (только глобальные строки);
   * - `board:<id>` → { boardId };
   * - `task:<id>` → { taskId, boardId } (доска задачи передаётся из списка подписок,
   *   чтобы порядок task > board > global совпадал с серверным).
   */
  function scopeContext(
    scope: string,
    boardId?: number | null
  ): { boardId: number | null; taskId: number | null } {
    const parsed = parseNotificationScope(scope)
    if (parsed?.kind === 'board') return { boardId: parsed.boardId, taskId: null }
    if (parsed?.kind === 'task') {
      const board = Number(boardId)
      return {
        boardId: Number.isInteger(board) && board > 0 ? board : null,
        taskId: parsed.taskId
      }
    }
    return { boardId: null, taskId: null }
  }

  /**
   * Включён ли тип в области `scope`: 'global' (по умолчанию), 'board:<id>'
   * или 'task:<id>' (для задачи можно передать boardId — тогда действует
   * цепочка task > board > global, как на сервере).
   */
  function isEnabled(
    category: NotificationCategory,
    type: string,
    scope = 'global',
    boardId?: number | null
  ): boolean {
    const rows = prefs.value
      .filter(item => item.category === category)
      .map(item => ({
        scope: item.scope,
        category: item.category,
        type: item.type,
        enabled: item.enabled
      }))

    const context = scopeContext(scope, boardId)
    if (context.boardId === null && context.taskId === null) {
      return resolveNotificationPreference(
        rows.filter(row => row.scope === 'global'),
        { category, type }
      )
    }
    return resolveNotificationPreference(rows, {
      category,
      type,
      boardId: context.boardId,
      taskId: context.taskId
    })
  }

  /** Сохранить тумблер (оптимистично: блокируем только его) */
  async function setEnabled(
    category: NotificationCategory,
    type: string,
    enabled: boolean,
    scope = 'global'
  ): Promise<void> {
    const key = prefKey(scope, category, type)
    if (savingKey.value) return
    savingKey.value = key
    try {
      const response = await api.put<{ item: NotificationPrefDto }>('/api/notifications/prefs', {
        scope,
        category,
        type,
        enabled
      })
      const item = response.item
      const index = prefs.value.findIndex(
        row =>
          row.scope === item.scope && row.category === item.category && row.type === item.type
      )
      if (index >= 0) prefs.value[index] = item
      else prefs.value = [...prefs.value, item]
    } finally {
      savingKey.value = null
    }
  }

  /** Типы категории для списка тумблеров */
  function typesOf(category: NotificationCategory) {
    return getToggleableNotificationTypes(category)
  }

  function isSaving(category: string, type: string, scope = 'global'): boolean {
    return savingKey.value === prefKey(scope, category, type)
  }

  return { prefs, loading, loaded, savingKey, load, isEnabled, setEnabled, typesOf, isSaving }
}
