// app/components/pages/Cabinet/Analytics/composables/useAnalyticsBehavior.ts
/**
 * 📈 Состояние вкладки «Поведение» (/cabinet/analytics):
 * - обзор за период (вовлечённость, скролл, UX-диагностика, ошибки) —
 *   GET /api/search-analytics/behavior/overview;
 * - пути пользователей (Sankey + переходы) — GET /api/search-analytics/behavior/flow;
 * - поведение выбранной страницы (карта кликов, карта скролла, поля форм, ошибки) —
 *   GET /api/search-analytics/behavior/page.
 *
 * Загрузка ленивая: вкладка запрашивает данные при открытии/смене периода.
 * Устаревшие ответы отбрасываются по номеру запроса.
 */
import { ref } from 'vue'
import { useApi } from '~/composables/useApi'
import type {
  BehaviorFlowResponse,
  BehaviorOverviewResponse,
  BehaviorPageResponse
} from 'shared/types/behavior'

/** Периоды вкладки «Поведение» (дней) */
export const BEHAVIOR_PERIOD_OPTIONS = [7, 30, 90] as const

export type BehaviorDeviceFilter = 'all' | 'desktop' | 'mobile' | 'tablet'

function errorText(e: any, fallback: string): string {
  return e?.data?.statusMessage || e?.statusMessage || e?.message || fallback
}

export function useAnalyticsBehavior() {
  const api = useApi()

  const days = ref<number>(30)

  const overview = ref<BehaviorOverviewResponse | null>(null)
  const flow = ref<BehaviorFlowResponse | null>(null)

  const overviewLoading = ref(false)
  const flowLoading = ref(false)
  const overviewError = ref<string | null>(null)
  const flowError = ref<string | null>(null)

  // Выбранная страница для детального блока (карта кликов/скролла/форм)
  const pagePath = ref<string | null>(null)
  const pageDevice = ref<BehaviorDeviceFilter>('all')
  const pageData = ref<BehaviorPageResponse | null>(null)
  const pageLoading = ref(false)
  const pageError = ref<string | null>(null)

  let overviewRequestId = 0
  let flowRequestId = 0
  let pageRequestId = 0

  async function loadOverview() {
    const requestId = ++overviewRequestId
    overviewLoading.value = true
    overviewError.value = null
    try {
      const res = await api.get<BehaviorOverviewResponse>('/api/search-analytics/behavior/overview', {
        query: { days: days.value }
      })
      if (requestId !== overviewRequestId) return
      overview.value = res
    } catch (e: any) {
      if (requestId !== overviewRequestId) return
      overviewError.value = errorText(e, 'Не удалось загрузить обзор поведения')
    } finally {
      if (requestId === overviewRequestId) overviewLoading.value = false
    }
  }

  async function loadFlow() {
    const requestId = ++flowRequestId
    flowLoading.value = true
    flowError.value = null
    try {
      const res = await api.get<BehaviorFlowResponse>('/api/search-analytics/behavior/flow', {
        query: { days: days.value }
      })
      if (requestId !== flowRequestId) return
      flow.value = res
    } catch (e: any) {
      if (requestId !== flowRequestId) return
      flowError.value = errorText(e, 'Не удалось загрузить пути пользователей')
    } finally {
      if (requestId === flowRequestId) flowLoading.value = false
    }
  }

  async function loadPage(path?: string) {
    if (path !== undefined) {
      // Смена страницы: старую карту не показываем, пока не придёт новая
      if (path !== pagePath.value) pageData.value = null
      pagePath.value = path
    }
    if (!pagePath.value) return

    const requestId = ++pageRequestId
    pageLoading.value = true
    pageError.value = null
    try {
      const res = await api.get<BehaviorPageResponse>('/api/search-analytics/behavior/page', {
        query: {
          path: pagePath.value,
          days: days.value,
          device: pageDevice.value === 'all' ? undefined : pageDevice.value
        }
      })
      if (requestId !== pageRequestId) return
      pageData.value = res
    } catch (e: any) {
      if (requestId !== pageRequestId) return
      pageError.value = errorText(e, 'Не удалось загрузить поведение страницы')
    } finally {
      if (requestId === pageRequestId) pageLoading.value = false
    }
  }

  /** Загрузить всё для активной вкладки (обзор + пути + выбранная страница) */
  async function loadAll() {
    await Promise.all([loadOverview(), loadFlow()])
    if (pagePath.value) loadPage()
  }

  return {
    days,
    overview,
    flow,
    overviewLoading,
    flowLoading,
    overviewError,
    flowError,
    pagePath,
    pageDevice,
    pageData,
    pageLoading,
    pageError,
    loadOverview,
    loadFlow,
    loadPage,
    loadAll
  }
}
