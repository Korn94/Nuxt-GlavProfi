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
 * - тонкие настройки по доске (`scope: 'board:<id>'`) — карточка «Подписки на доски».
 * Отсутствующая строка = значение по умолчанию категории
 * (`NOTIFICATION_CATEGORY_META[category].defaultEnabled`); эффективное значение
 * по доске считается общей логикой `resolveNotificationPreference`
 * (board > global, точный тип > '*') — как на сервере.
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

  /** ID доски из scope `board:<id>` (иначе null) */
  function boardIdOf(scope: string): number | null {
    const parsed = parseNotificationScope(scope)
    return parsed?.kind === 'board' ? parsed.boardId : null
  }

  /**
   * Включён ли тип в области `scope` ('global' по умолчанию, либо 'board:<id>').
   * Разрешение — общая чистая логика: для доски board > global, точный тип > '*'.
   */
  function isEnabled(category: NotificationCategory, type: string, scope = 'global'): boolean {
    const rows = prefs.value
      .filter(item => item.category === category)
      .map(item => ({
        scope: item.scope,
        category: item.category,
        type: item.type,
        enabled: item.enabled
      }))

    const boardId = boardIdOf(scope)
    if (boardId === null) {
      return resolveNotificationPreference(
        rows.filter(row => row.scope === 'global'),
        { category, type }
      )
    }
    return resolveNotificationPreference(rows, { category, type, boardId })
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
