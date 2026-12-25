// app/components/pages/Cabinet/Analytics/composables/useAnalyticsSeo.ts
/**
 * 🔗 Состояние сквозной аналитики (вкладки «SEO + поведение» и «Запросы»):
 * период в днях, обзор страниц (Яндекс × онлайн), запросы и «возможности».
 *
 * Загрузка ленивая: каждая вкладка запрашивает свои данные при открытии
 * и при смене периода. Устаревшие ответы отбрасываются по номеру запроса.
 */
import { ref } from 'vue'
import { useApi } from '~/composables/useApi'
import type {
  AnalyticsOpportunitiesResponse,
  AnalyticsOverviewResponse,
  AnalyticsQueriesResponse,
} from 'shared/types/analytics'

/** Периоды, доступные в сквозной аналитике (дней) */
export const SEO_PERIOD_OPTIONS = [7, 30, 90] as const

function errorText(e: any, fallback: string): string {
  return e?.data?.statusMessage || e?.statusMessage || e?.message || fallback
}

export function useAnalyticsSeo() {
  const api = useApi()

  const days = ref<number>(30)

  const overview = ref<AnalyticsOverviewResponse | null>(null)
  const queries = ref<AnalyticsQueriesResponse | null>(null)
  const opportunities = ref<AnalyticsOpportunitiesResponse | null>(null)

  const overviewLoading = ref(false)
  const queriesLoading = ref(false)
  const overviewError = ref<string | null>(null)
  const queriesError = ref<string | null>(null)

  let overviewRequestId = 0
  let queriesRequestId = 0

  async function loadOverview() {
    const requestId = ++overviewRequestId
    overviewLoading.value = true
    overviewError.value = null
    try {
      const [ov, opp] = await Promise.all([
        api.get<AnalyticsOverviewResponse>('/api/search-analytics/overview', {
          query: { days: days.value },
        }),
        api.get<AnalyticsOpportunitiesResponse>('/api/search-analytics/opportunities', {
          query: { days: days.value },
        }),
      ])
      if (requestId !== overviewRequestId) return
      overview.value = ov
      opportunities.value = opp
    } catch (e: any) {
      if (requestId !== overviewRequestId) return
      overviewError.value = errorText(e, 'Не удалось загрузить сквозную аналитику')
    } finally {
      if (requestId === overviewRequestId) overviewLoading.value = false
    }
  }

  async function loadQueries() {
    const requestId = ++queriesRequestId
    queriesLoading.value = true
    queriesError.value = null
    try {
      const res = await api.get<AnalyticsQueriesResponse>('/api/search-analytics/queries', {
        query: { days: days.value },
      })
      if (requestId !== queriesRequestId) return
      queries.value = res
    } catch (e: any) {
      if (requestId !== queriesRequestId) return
      queriesError.value = errorText(e, 'Не удалось загрузить поисковые запросы')
    } finally {
      if (requestId === queriesRequestId) queriesLoading.value = false
    }
  }

  return {
    days,
    overview,
    queries,
    opportunities,
    overviewLoading,
    queriesLoading,
    overviewError,
    queriesError,
    loadOverview,
    loadQueries,
  }
}
