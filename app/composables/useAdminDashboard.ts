// app/composables/useAdminDashboard.ts
/**
 * Данные главной страницы администратора.
 *
 * ✅ Один запрос GET /api/dashboard/admin вместо 10+ запросов с агрегацией на клиенте
 * ✅ Общий период для всех финансовых виджетов
 * ✅ Один таймер автообновления (пауза, пока вкладка скрыта)
 * ✅ Тихое обновление: при повторной загрузке карточки не прячутся под скелетон
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import type { AdminDashboardData } from '~/types/adminDashboard'

const AUTO_REFRESH_MS = 5 * 60 * 1000

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export type PeriodPreset = 'month' | 'prevMonth' | 'quarter' | 'year'

/** Границы периода-пресета в формате YYYY-MM-DD */
export function getPresetRange(preset: PeriodPreset) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  switch (preset) {
    case 'prevMonth':
      return { startDate: ymd(new Date(y, m - 1, 1)), endDate: ymd(new Date(y, m, 0)) }
    case 'quarter': {
      const qStart = Math.floor(m / 3) * 3
      return { startDate: ymd(new Date(y, qStart, 1)), endDate: ymd(new Date(y, qStart + 3, 0)) }
    }
    case 'year':
      return { startDate: ymd(new Date(y, 0, 1)), endDate: ymd(new Date(y, 11, 31)) }
    default:
      return { startDate: ymd(new Date(y, m, 1)), endDate: ymd(new Date(y, m + 1, 0)) }
  }
}

export function useAdminDashboard() {
  const api = useApi()

  const data = ref<AdminDashboardData | null>(null)
  const isLoading = ref(true)       // первая загрузка (скелетоны)
  const isRefreshing = ref(false)   // тихое обновление (крутится иконка)
  const error = ref<string | null>(null)
  const range = ref(getPresetRange('month'))

  let timer: ReturnType<typeof setInterval> | null = null
  let requestId = 0

  async function load() {
    const id = ++requestId
    if (data.value) isRefreshing.value = true
    else isLoading.value = true
    error.value = null

    try {
      const result = await api.get<AdminDashboardData>('/api/dashboard/admin', {
        params: { startDate: range.value.startDate, endDate: range.value.endDate }
      })
      // Игнорируем устаревший ответ, если за это время запрошен более новый период
      if (id !== requestId) return
      data.value = result
    } catch (e: any) {
      if (id !== requestId) return
      console.error('[Главная] Ошибка загрузки сводки:', e)
      error.value = e?.data?.message || e?.message || 'Не удалось загрузить данные'
    } finally {
      if (id === requestId) {
        isLoading.value = false
        isRefreshing.value = false
      }
    }
  }

  function setRange(startDate: string, endDate: string) {
    range.value = { startDate, endDate }
    return load()
  }

  function stopTimer() {
    if (timer) clearInterval(timer)
    timer = null
  }

  function startTimer() {
    stopTimer()
    timer = setInterval(() => {
      // Не дёргаем сервер, пока вкладка скрыта
      if (document.visibilityState === 'visible') load()
    }, AUTO_REFRESH_MS)
  }

  function onVisible() {
    if (document.visibilityState !== 'visible' || !data.value) return
    // Вернулись на вкладку после долгого перерыва — обновляем сразу
    const age = Date.now() - new Date(data.value.generatedAt).getTime()
    if (age > AUTO_REFRESH_MS) load()
  }

  onMounted(() => {
    load()
    startTimer()
    document.addEventListener('visibilitychange', onVisible)
  })

  onBeforeUnmount(() => {
    stopTimer()
    document.removeEventListener('visibilitychange', onVisible)
  })

  const updatedAt = computed(() =>
    data.value
      ? new Date(data.value.generatedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
      : '—'
  )

  return { data, isLoading, isRefreshing, error, range, updatedAt, load, setRange }
}
