// app/components/pages/Cabinet/Analytics/composables/useAnalyticsPages.ts
/**
 * 📊 Состояние страницы «Аналитика»: список страниц, квота, автосбор, кнопки обновления.
 *
 * Пока есть выгрузки «в процессе» (Яндекс формирует отчёт от 20 минут до 24 часов),
 * список опрашивается раз в POLL_MS: сервер сам подтягивает готовые отчёты по cron,
 * а страница лишь показывает свежее состояние.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { useNotifications } from '~/composables/useNotifications'
import type { AnalyticsPagesResponse } from 'shared/types/analytics'

const POLL_MS = 60_000

function errorText(e: any, fallback: string): string {
  return e?.data?.statusMessage || e?.statusMessage || e?.message || fallback
}

export function useAnalyticsPages() {
  const api = useApi()
  const notifications = useNotifications()

  const data = ref<AnalyticsPagesResponse | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  /** Пути страниц, по которым сейчас идёт запрос на выгрузку */
  const starting = ref<Set<string>>(new Set())
  const checking = ref(false)
  const togglingAuto = ref(false)

  let timer: ReturnType<typeof setInterval> | null = null

  const pages = computed(() => data.value?.pages ?? [])
  const hasActiveTasks = computed(() => (data.value?.activeTasks ?? 0) > 0)

  async function load(silent = false) {
    if (!silent) loading.value = true
    try {
      data.value = await api.get<AnalyticsPagesResponse>('/api/search-analytics/pages')
      error.value = null
    } catch (e: any) {
      error.value = errorText(e, 'Не удалось загрузить список страниц')
    } finally {
      loading.value = false
    }
  }

  async function refreshPage(path: string) {
    if (starting.value.has(path)) return
    starting.value = new Set(starting.value).add(path)

    try {
      const res = await api.post<{ days: number; from: string; to: string; limitedByQuota: boolean }>(
        '/api/search-analytics/refresh',
        { path }
      )
      notifications.success(
        `Запрошено ${res.days} дн. (${res.from} — ${res.to}).`
          + (res.limitedByQuota ? ' Не хватило лимита на все дни — остальное позже.' : '')
          + ' Яндекс формирует отчёт от 20 минут до 24 часов.',
        path
      )
    } catch (e: any) {
      notifications.error(errorText(e, 'Не удалось запустить выгрузку'), path)
    } finally {
      const next = new Set(starting.value)
      next.delete(path)
      starting.value = next
      await load(true)
    }
  }

  async function checkTasks() {
    if (checking.value) return
    checking.value = true
    try {
      const res = await api.post<{ checked: number; completed: number; failed: number; stillRunning: number }>(
        '/api/search-analytics/check'
      )
      if (!res.checked) {
        notifications.info('Нет выгрузок, ожидающих ответа Яндекса')
      } else {
        notifications.info(
          `Проверено: ${res.checked}. Готово: ${res.completed}, в работе: ${res.stillRunning}, с ошибкой: ${res.failed}`
        )
      }
    } catch (e: any) {
      notifications.error(errorText(e, 'Не удалось проверить выгрузки'))
    } finally {
      checking.value = false
      await load(true)
    }
  }

  async function setAuto(enabled: boolean) {
    if (togglingAuto.value) return
    togglingAuto.value = true
    try {
      await api.post('/api/search-analytics/auto', { enabled })
      notifications.success(enabled ? 'Автосбор включён' : 'Автосбор выключен')
    } catch (e: any) {
      notifications.error(errorText(e, 'Не удалось переключить автосбор'))
    } finally {
      togglingAuto.value = false
      await load(true)
    }
  }

  function start() {
    load()
    if (timer) return
    timer = setInterval(() => {
      if (hasActiveTasks.value && !document.hidden) load(true)
    }, POLL_MS)
  }

  function stop() {
    if (!timer) return
    clearInterval(timer)
    timer = null
  }

  onBeforeUnmount(stop)

  return {
    data,
    pages,
    loading,
    error,
    starting,
    checking,
    togglingAuto,
    hasActiveTasks,
    load,
    refreshPage,
    checkTasks,
    setAuto,
    start,
    stop,
  }
}
