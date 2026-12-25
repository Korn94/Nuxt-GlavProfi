// server/services/analytics/overview.ts
/**
 * 🔗 Сборка сквозной таблицы «SEO + поведение» (страница × Яндекс × онлайн).
 *
 * Ключ связки — путь страницы (нормализованный, с ведущим слэшем):
 *  - Яндекс: показы/клики/CTR/позиция/запросы (за период в днях);
 *  - Онлайн: просмотры, визиты-входы, органика Яндекса, время/скролл, обращения.
 * Плюс дневной ряд для графика «Яндекс ↔ сайт» и сводные итоги.
 */
import type {
  AnalyticsDailyComparePoint,
  AnalyticsOverviewResponse,
  AnalyticsOverviewRow,
  AnalyticsOverviewTotals,
} from '../../../shared/types/analytics'
import { WINDOW_DAYS, ctrPct, pct, round } from './common'
import {
  loadLastYandexDate,
  loadYandexDaily,
  loadYandexPathAggregates,
  type YandexDailyAggregate,
  type YandexPathAggregate,
} from './yandex'
import {
  loadSiteDaily,
  loadSitePathAggregates,
  loadSiteVisitorsTotal,
  loadStaffSessionIds,
  type SiteDailyAggregate,
  type SitePathAggregate,
} from './site'

export interface OverviewOptions {
  /** Одна страница (детализация) */
  path?: string
  /** Исключать визиты сотрудников (по умолчанию да) */
  excludeStaff?: boolean
}

/** Строка таблицы из агрегатов Яндекса и онлайна */
export function buildOverviewRow(
  path: string,
  yandex?: YandexPathAggregate,
  site?: SitePathAggregate
): AnalyticsOverviewRow {
  const clicks = yandex?.clicks ?? 0
  const impressions = yandex?.impressions ?? 0
  const landingVisits = site?.landingVisits ?? 0
  const organicVisits = site?.organicVisits ?? 0
  const conversions = site?.conversions ?? 0
  const bounces = site?.bounces ?? 0

  return {
    path,
    hasYandex: Boolean(yandex && (yandex.coveredDays > 0 || impressions > 0 || clicks > 0 || yandex.queries > 0)),
    impressions,
    clicks,
    ctr: ctrPct(clicks, impressions),
    position: yandex?.position ?? 0,
    queries: yandex?.queries ?? 0,
    coveredDays: yandex?.coveredDays ?? 0,

    hasSite: Boolean(site && (site.views > 0 || landingVisits > 0 || site.exits > 0)),
    views: site?.views ?? 0,
    visitors: site?.visitors ?? 0,
    landingVisits,
    organicVisits,
    organicCaptureRate: pct(organicVisits, clicks),
    avgSeconds: Math.round(site?.avgSeconds ?? 0),
    avgScroll: Math.round(site?.avgScroll ?? 0),
    exits: site?.exits ?? 0,
    exitRate: pct(site?.exits ?? 0, site?.views ?? 0),
    conversions,
    conversionRate: pct(conversions, landingVisits),
    bounceRate: pct(bounces, landingVisits),
  }
}

/** Сводные итоги по агрегатам (средние — взвешенные по просмотрам/показам) */
function buildOverviewTotals(
  yandexList: YandexPathAggregate[],
  siteList: SitePathAggregate[]
): AnalyticsOverviewTotals {
  let clicks = 0
  let impressions = 0
  let positionWeighted = 0
  let queries = 0
  for (const y of yandexList) {
    clicks += y.clicks
    impressions += y.impressions
    positionWeighted += y.position * y.impressions
    queries += y.queries
  }

  let views = 0
  let landingVisits = 0
  let organicVisits = 0
  let conversions = 0
  let bounces = 0
  let secondsWeighted = 0
  let scrollWeighted = 0
  for (const s of siteList) {
    views += s.views
    landingVisits += s.landingVisits
    organicVisits += s.organicVisits
    conversions += s.conversions
    bounces += s.bounces
    secondsWeighted += s.avgSeconds * s.views
    scrollWeighted += s.avgScroll * s.views
  }

  return {
    impressions,
    clicks,
    ctr: ctrPct(clicks, impressions),
    position: impressions > 0 ? round(positionWeighted / impressions) : 0,
    queries,
    views,
    visitors: 0, // подставляется в buildOverview (уникальные за период)
    landingVisits,
    organicVisits,
    organicCaptureRate: pct(organicVisits, clicks),
    avgSeconds: views > 0 ? Math.round(secondsWeighted / views) : 0,
    avgScroll: views > 0 ? Math.round(scrollWeighted / views) : 0,
    conversions,
    conversionRate: pct(conversions, landingVisits),
    bounceRate: pct(bounces, landingVisits),
  }
}

/** Слияние дневных рядов Яндекса и онлайна по дате */
function buildDailyCompare(
  yandexDaily: Map<string, YandexDailyAggregate>,
  siteDaily: Map<string, SiteDailyAggregate>
): AnalyticsDailyComparePoint[] {
  const days = [...new Set([...yandexDaily.keys(), ...siteDaily.keys()])].sort()
  return days.map((day) => {
    const y = yandexDaily.get(day)
    const s = siteDaily.get(day)
    return {
      day,
      yandexClicks: y?.clicks ?? 0,
      yandexImpressions: y?.impressions ?? 0,
      yandexPosition: y?.position ?? 0,
      views: s?.views ?? 0,
      visits: s?.visits ?? 0,
      organicVisits: s?.organicVisits ?? 0,
      conversions: s?.conversions ?? 0,
    }
  })
}

/** Собрать сквозную таблицу «SEO + поведение» за период */
export async function buildOverview(
  days: number,
  options: OverviewOptions = {}
): Promise<AnalyticsOverviewResponse> {
  const excludeStaff = options.excludeStaff !== false
  const path = options.path
  const staffSessionIds = excludeStaff ? await loadStaffSessionIds() : []

  const [yandexMap, siteMap, yandexDaily, siteDaily, visitorsTotal, lastYandexDate] = await Promise.all([
    loadYandexPathAggregates(days, path),
    loadSitePathAggregates(days, { excludeStaff, path, staffSessionIds }),
    loadYandexDaily(days, path),
    loadSiteDaily(days, { excludeStaff, path, staffSessionIds }),
    loadSiteVisitorsTotal(days, { excludeStaff, path, staffSessionIds }),
    loadLastYandexDate(days),
  ])

  const keys = new Set<string>([...yandexMap.keys(), ...siteMap.keys()])
  if (path) keys.add(path)

  const rows = [...keys].map(key => buildOverviewRow(key, yandexMap.get(key), siteMap.get(key)))
  rows.sort((a, b) =>
    (b.impressions - a.impressions) || (b.views - a.views) || a.path.localeCompare(b.path)
  )

  const totals = buildOverviewTotals([...yandexMap.values()], [...siteMap.values()])
  totals.visitors = path ? (siteMap.get(path)?.visitors ?? 0) : visitorsTotal

  return {
    days,
    windowDays: WINDOW_DAYS,
    lastYandexDate,
    path: path ?? null,
    rows,
    totals,
    daily: buildDailyCompare(yandexDaily, siteDaily),
  }
}
