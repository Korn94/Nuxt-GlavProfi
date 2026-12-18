// server/api/search-analytics/pages.get.ts
/**
 * 📊 GET /api/search-analytics/pages
 *
 * Список публичных страниц (из sitemap.xml) со статусом сбора статистики Яндекса:
 * сколько дней сохранено, сколько можно догрузить (≤ 90), что ждёт ответа,
 * остаток суточной квоты и состояние автосбора.
 *
 * ⚠️ Только admin: требование в server/middleware/auth.ts ('/api/search-analytics').
 */
import { defineEventHandler, setHeader } from 'h3'
import type { AnalyticsPageRow, AnalyticsPagesResponse } from '../../../shared/types/analytics'
import { describeYandexError, getYandexConfig } from '../../services/yandexWebmaster/client'
import { getAvailableDates, getQuota, loadCoverage, missingDates } from '../../services/yandexWebmaster/coverage'
import { WINDOW_DAYS, mskDate, windowStartDate } from '../../services/yandexWebmaster/dates'
import { listPublicPaths } from '../../services/yandexWebmaster/pages'
import { SETTING_AUTO_MESSAGE, getSetting, isAutoEnabled } from '../../services/yandexWebmaster/settings'

/** Даты окна без сегодняшнего дня — запасной вариант, если Яндекс не ответил */
function fallbackDates(): string[] {
  const dates: string[] = []
  for (let offset = -(WINDOW_DAYS - 1); offset < 0; offset++) dates.push(mskDate(offset))
  return dates
}

export default defineEventHandler(async (event): Promise<AnalyticsPagesResponse> => {
  setHeader(event, 'Cache-Control', 'no-store')

  const config = getYandexConfig()
  const [paths, coverage, quota, autoEnabled, autoMessage] = await Promise.all([
    listPublicPaths(),
    loadCoverage(),
    getQuota(),
    isAutoEnabled(),
    getSetting(SETTING_AUTO_MESSAGE),
  ])

  let available = fallbackDates()
  let apiError: string | null = null
  let latestAvailableDate: string | null = null

  if (config) {
    try {
      available = await getAvailableDates(config)
      latestAvailableDate = available[available.length - 1] ?? null
    } catch (error) {
      apiError = describeYandexError(error)
    }
  }

  const start = windowStartDate()
  const today = mskDate()

  const pages: AnalyticsPageRow[] = paths.map((path) => {
    const item = coverage.get(path)
    const covered = [...(item?.covered ?? [])].sort()

    return {
      path,
      coveredDays: covered.length,
      firstDate: covered[0] ?? null,
      lastDate: covered[covered.length - 1] ?? null,
      missingDays: missingDates(item, available).length,
      pendingDays: item?.pending.size ?? 0,
      hasData: (item?.rows ?? 0) > 0,
      totalClicks: item?.clicks ?? 0,
      totalImpressions: item?.impressions ?? 0,
      lastError: item?.lastError ?? null,
    }
  })

  let activeTasks = 0
  for (const item of coverage.values()) if (item.pending.size) activeTasks++

  return {
    configured: Boolean(config),
    windowDays: WINDOW_DAYS,
    availableDays: available.filter(date => date >= start && date < today).length,
    quota,
    auto: { enabled: autoEnabled, message: autoMessage || '' },
    activeTasks,
    latestAvailableDate,
    pages,
    apiError,
  }
})
