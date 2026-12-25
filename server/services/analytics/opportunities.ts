// server/services/analytics/opportunities.ts
/**
 * 💡 «Возможности» сквозной аналитики — что можно улучшить (анти-шум по порогам):
 *  - low_ctr        — много показов, позиция 2–15, но CTR заметно ниже ориентира;
 *  - cannibalization — один запрос ведёт на несколько страниц;
 *  - weak_behavior  — клики из поиска есть, но на странице высокие отказы/низкий скролл;
 *  - no_conversion  — есть органика Яндекса, но нет обращений;
 *  - traffic_drop   — клики за неделю заметно просели к предыдущей неделе.
 */
import type {
  AnalyticsOpportunitiesResponse,
  AnalyticsOpportunity,
  AnalyticsOpportunityKind,
} from '../../../shared/types/analytics'
import { WINDOW_DAYS, ctrPct, expectedCtrForPosition, pct } from './common'
import {
  loadLastYandexDate,
  loadYandexPathAggregates,
  loadYandexPeriodCompare,
  loadYandexQueryAggregates,
  loadYandexQueryPages,
} from './yandex'
import { loadSitePathAggregates, loadStaffSessionIds } from './site'

/** Порог показов, ниже которого запрос/страница не попадает в «возможности» */
export const MIN_IMPRESSIONS = 300
/** Порог кликов из поиска для проверки поведения на странице */
export const MIN_CLICKS = 20
/** Порог органических визитов для проверки конверсии */
export const MIN_ORGANIC_VISITS = 20
/** Минимум кликов в предыдущей неделе для поиска просадки */
const MIN_PREV_CLICKS = 10
/** Доля от прошлой недели, ниже которой считаем просадкой (0.7 = падение ≥ 30%) */
const DROP_RATIO = 0.7
/** CTR ниже этой доли от ориентира считаем «низким» (0.6 = 60% от нормы) */
const LOW_CTR_RATIO = 0.6
/** Максимум строк в ответе */
const OPPORTUNITIES_LIMIT = 100

/** Грубый ориентир CTR (%) по средней позиции — см. expectedCtrForPosition в common.ts */

/** Пустая «возможность» с нулевыми полями (заполняем только нужные) */
function baseOpportunity(kind: AnalyticsOpportunityKind): AnalyticsOpportunity {
  return {
    kind,
    score: 0,
    path: null,
    query: null,
    impressions: 0,
    clicks: 0,
    ctr: 0,
    position: 0,
    pages: 0,
    expectedCtr: 0,
    prevClicks: 0,
    prevImpressions: 0,
    visits: 0,
    organicVisits: 0,
    conversions: 0,
    conversionRate: 0,
    bounceRate: 0,
    avgScroll: 0,
  }
}

export interface OpportunitiesOptions {
  excludeStaff?: boolean
}

/** Собрать список «возможностей» за период */
export async function buildOpportunities(
  days: number,
  options: OpportunitiesOptions = {}
): Promise<AnalyticsOpportunitiesResponse> {
  const excludeStaff = options.excludeStaff !== false
  const staffSessionIds = excludeStaff ? await loadStaffSessionIds() : []

  const [yandexMap, siteMap, queryAggs, periodCompare, lastYandexDate] = await Promise.all([
    loadYandexPathAggregates(days),
    loadSitePathAggregates(days, { excludeStaff, staffSessionIds }),
    loadYandexQueryAggregates(days, 300),
    loadYandexPeriodCompare(7),
    loadLastYandexDate(days),
  ])
  const pagesByQuery = await loadYandexQueryPages(days, queryAggs.map(row => row.query))

  const rows: AnalyticsOpportunity[] = []

  // 1. Низкий CTR по запросам (большой спрос — слабый сниппет)
  for (const q of queryAggs) {
    if (q.impressions < MIN_IMPRESSIONS) continue
    if (q.position < 2 || q.position > 15) continue
    const expected = expectedCtrForPosition(q.position)
    const ctr = ctrPct(q.clicks, q.impressions)
    if (expected <= 0 || ctr >= expected * LOW_CTR_RATIO) continue
    const topPage = pagesByQuery.get(q.query)?.[0]
    rows.push({
      ...baseOpportunity('low_ctr'),
      score: Math.round(q.impressions * (expected - ctr) / 100),
      path: topPage?.path ?? null,
      query: q.query,
      impressions: q.impressions,
      clicks: q.clicks,
      ctr,
      position: q.position,
      pages: q.pages,
      expectedCtr: expected,
    })
  }

  // 2. Каннибализация: один запрос — несколько страниц
  for (const q of queryAggs) {
    if (q.pages < 2 || q.impressions < MIN_IMPRESSIONS) continue
    const topPage = pagesByQuery.get(q.query)?.[0]
    rows.push({
      ...baseOpportunity('cannibalization'),
      score: Math.round(q.impressions * (q.pages - 1) / 100),
      path: topPage?.path ?? null,
      query: q.query,
      impressions: q.impressions,
      clicks: q.clicks,
      ctr: ctrPct(q.clicks, q.impressions),
      position: q.position,
      pages: q.pages,
    })
  }

  // 3. Слабое поведение на странице, куда ведут клики из поиска
  for (const [path, ya] of yandexMap) {
    if (ya.clicks < MIN_CLICKS) continue
    const site = siteMap.get(path)
    if (!site || (site.views === 0 && site.landingVisits === 0)) continue

    const bounceRate = pct(site.bounces, site.landingVisits)
    const avgScroll = Math.round(site.avgScroll)
    const highBounce = bounceRate >= 65
    const lowScroll = avgScroll < 25
    if (!highBounce && !lowScroll) continue

    const score = Math.round(ya.clicks * (bounceRate / 100) + (lowScroll ? ya.clicks * 0.3 : 0))
    if (score <= 0) continue

    rows.push({
      ...baseOpportunity('weak_behavior'),
      score,
      path,
      impressions: ya.impressions,
      clicks: ya.clicks,
      ctr: ctrPct(ya.clicks, ya.impressions),
      position: ya.position,
      visits: site.landingVisits || site.views,
      organicVisits: site.organicVisits,
      conversions: site.conversions,
      conversionRate: pct(site.conversions, site.landingVisits),
      bounceRate,
      avgScroll,
    })
  }

  // 4. Есть органика Яндекса, но нет обращений
  for (const [path, site] of siteMap) {
    if (site.organicVisits < MIN_ORGANIC_VISITS) continue
    if (site.conversions > 0) continue
    const ya = yandexMap.get(path)
    rows.push({
      ...baseOpportunity('no_conversion'),
      score: site.organicVisits,
      path,
      impressions: ya?.impressions ?? 0,
      clicks: ya?.clicks ?? 0,
      ctr: ctrPct(ya?.clicks ?? 0, ya?.impressions ?? 0),
      position: ya?.position ?? 0,
      visits: site.landingVisits,
      organicVisits: site.organicVisits,
      conversions: 0,
      conversionRate: 0,
      bounceRate: pct(site.bounces, site.landingVisits),
      avgScroll: Math.round(site.avgScroll),
    })
  }

  // 5. Просадка кликов: последняя неделя против предыдущей
  for (const cmp of periodCompare) {
    if (cmp.prevClicks < MIN_PREV_CLICKS) continue
    if (cmp.recentClicks > cmp.prevClicks * DROP_RATIO) continue
    const site = siteMap.get(cmp.path)
    const ya = yandexMap.get(cmp.path)
    rows.push({
      ...baseOpportunity('traffic_drop'),
      score: cmp.prevClicks - cmp.recentClicks,
      path: cmp.path,
      impressions: cmp.recentImpressions,
      clicks: cmp.recentClicks,
      ctr: ctrPct(cmp.recentClicks, cmp.recentImpressions),
      position: ya?.position ?? 0,
      prevClicks: cmp.prevClicks,
      prevImpressions: cmp.prevImpressions,
      visits: site?.landingVisits ?? 0,
      organicVisits: site?.organicVisits ?? 0,
      conversions: site?.conversions ?? 0,
      conversionRate: pct(site?.conversions ?? 0, site?.landingVisits ?? 0),
      bounceRate: pct(site?.bounces ?? 0, site?.landingVisits ?? 0),
      avgScroll: Math.round(site?.avgScroll ?? 0),
    })
  }

  rows.sort((a, b) => b.score - a.score)
  const limited = rows.slice(0, OPPORTUNITIES_LIMIT)

  return {
    days,
    windowDays: WINDOW_DAYS,
    lastYandexDate,
    rows: limited,
    thresholds: {
      minImpressions: MIN_IMPRESSIONS,
      minClicks: MIN_CLICKS,
      minOrganicVisits: MIN_ORGANIC_VISITS,
    },
  }
}
