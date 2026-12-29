// app/composables/notifications/useNotificationPrefs.ts
/**
 * ⚙️ Настройки уведомлений кабинета (таблица `user_notification_prefs`).
 *
 * API: GET /api/notifications/prefs → сохранённые переопределения;
 *      PUT /api/notifications/prefs → включить/выключить тип (scope: 'global').
 *
 * Пока UI переключает только глобальные настройки; модель уже поддерживает
 * области board:<id> / task:<id> (задел под подписки/настройки доски).
 * Отсутствующая строка = значение по умолчанию категории
 * (`NOTIFICATION_CATEGORY_META[category].defaultEnabled`).
 */
import { ref } from 'vue'
import { useApi } from '~/composables/useApi'
import {
  NOTIFICATION_CATEGORY_META,
  getToggleableNotificationTypes,
  type NotificationCategory
} from 'shared/constants/notifications'
import type { NotificationPrefDto, NotificationPrefsResponse } from 'shared/types/notifications'

export function useNotificationPrefs() {
  const api = useApi()

  const prefs = ref<NotificationPrefDto[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  /** Ключ сохраняемой настройки `category:type` (блокирует тумблер) */
  const savingKey = ref<string | null>(null)

  function prefKey(category: string, type: string): string {
    return `${category}:${type}`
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

  /** Включён ли тип (строка 'global' → иначе дефолт категории) */
  function isEnabled(category: NotificationCategory, type: string): boolean {
    const row = prefs.value.find(
      item => item.scope === 'global' && item.category === category && item.type === type
    )
    if (row) return row.enabled
    return NOTIFICATION_CATEGORY_META[category]?.defaultEnabled ?? true
  }

  /** Сохранить тумблер (оптимистично: блокируем только его) */
  async function setEnabled(
    category: NotificationCategory,
    type: string,
    enabled: boolean
  ): Promise<void> {
    const key = prefKey(category, type)
    if (savingKey.value) return
    savingKey.value = key
    try {
      const response = await api.put<{ item: NotificationPrefDto }>('/api/notifications/prefs', {
        scope: 'global',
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

  function isSaving(category: string, type: string): boolean {
    return savingKey.value === prefKey(category, type)
  }

  return { prefs, loading, loaded, savingKey, load, isEnabled, setEnabled, typesOf, isSaving }
}
