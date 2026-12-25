// server/services/analytics/behavior.ts
/**
 * 📈 Агрегаты вкладки «Поведение» (/cabinet/analytics → «Поведение», только admin).
 *
 * Источники:
 * - site_visitor_sessions / site_visitor_pageviews / site_visitor_events (визиты, скролл, события);
 * - site_click_daily / site_click_target_daily (тепловая карта и цели кликов);
 * - site_page_landmarks (секции-ориентиры для карты скролла);
 * - site_client_errors_daily (ошибки клиента по fingerprint).
 *
 * Визиты сотрудников (linked_user_id) исключаются так же, как в /api/visitors/stats.
 * Для агрегатов без session_id (клики, ошибки) сотрудники/боты отсекаются на записи.
 */

import { and, desc, eq, gte, inArray, isNull, notInArray, sql } from 'drizzle-orm'
import { db } from '../../db'
import {
  siteClickDaily,
  siteClickTargetDaily,
  siteClientErrorsDaily,
  sitePageLandmarks,
  siteVisitorEvents,
  siteVisitorPageviews,
  siteVisitorSessions
} from '../../db/schema'
import { CHANNEL_LABELS, normalizePath, type TrafficChannel } from '../../utils/trafficSource'
import {
  CONVERSION_EVENT_TYPES,
  DEAD_CLICK_EVENT_TYPE,
  ENGAGEMENT_EVENT_TYPES,
  FORM_FIELD_ERROR_EVENT_TYPE,
  FORM_FIELD_FOCUS_EVENT_TYPE,
  LEAD_EVENT_TYPE,
  RAGE_CLICK_EVENT_TYPE,
  UX_EVENT_TYPES
} from '../../utils/visitorTypes'
import {
  breakFlowCycles,
  ENGAGED_MIN_PAGES,
  ENGAGED_MIN_SECONDS,
  normalizeBehaviorDevice,
  normalizeClickCells,
  scrollReachLevels
} from '../../../shared/utils/behavior'
import type {
  BehaviorChannelRow,
  BehaviorDailyPoint,
  BehaviorErrorRow,
  BehaviorFlowLink,
  BehaviorFlowNode,
  BehaviorFlowResponse,
  BehaviorJourneyRow,
  BehaviorLandmark,
  BehaviorLandmarkReach,
  BehaviorOverviewResponse,
  BehaviorPageResponse,
  BehaviorPageRow,
  BehaviorTotals,
  BehaviorTransitionRow,
  BehaviorUxTargetRow
} from '../../../shared/types/behavior'
import { num, pct, periodBorder, periodStartDate, round } from './common'
import { loadStaffSessionIds } from './site'

/** Типы событий-«действий» для метрики вовлечённости (без показов и UX-диагностики) */
const INTERACTION_EVENT_TYPES: string[] = [
  ...new Set<string>([
    ...CONVERSION_EVENT_TYPES,
    ...ENGAGEMENT_EVENT_TYPES,
    FORM_FIELD_FOCUS_EVENT_TYPE
  ])
]

const UX_TYPES: string[] = [...UX_EVENT_TYPES]

const channelLabel = (channel: string | null | undefined): string =>
  CHANNEL_LABELS[(channel || 'direct') as TrafficChannel] || channel || 'direct'

/** Условие «вовлечённый визит» (та же логика, что isEngagedVisit в shared/utils/behavior) */
function engagedSql(s: typeof siteVisitorSessions) {
  return sql<number>`SUM(CASE WHEN ${s.converted} = 1 OR ${s.activeSeconds} >= ${ENGAGED_MIN_SECONDS} OR ${s.pagesCount} >= ${ENGAGED_MIN_PAGES} THEN 1 ELSE 0 END)`
}

/** Обзор поведения за период: вовлечённость, скролл, UX-диагностика, ошибки */
export async function loadBehaviorOverview(
  days: number,
  options: { excludeStaff?: boolean } = {}
): Promise<BehaviorOverviewResponse> {
  const border = periodBorder(days)
  const startDay = periodStartDate(days)
  const excludeStaff = options.excludeStaff !== false
  const staffSessionIds = excludeStaff ? await loadStaffSessionIds() : []

  const s = siteVisitorSessions
  const pv = siteVisitorPageviews
  const ev = siteVisitorEvents
  const err = siteClientErrorsDaily

  const noStaffSession = excludeStaff ? isNull(s.linkedUserId) : undefined
  const noStaffPageview = excludeStaff && staffSessionIds.length ? notInArray(pv.sessionId, staffSessionIds) : undefined
  const noStaffEvent = excludeStaff && staffSessionIds.length ? notInArray(ev.sessionId, staffSessionIds) : undefined

  const engagedExpr = engagedSql(s)

  const [
    sessionTotalsRows,
    pvTotalsRows,
    interactionRows,
    dailySessionRows,
    dailyPvRows,
    dailyUxRows,
    channelRows,
    pageRows,
    exitRows
  ] = await Promise.all([
    db.select({
      visits: sql<number>`COUNT(*)`,
      visitors: sql<number>`COUNT(DISTINCT ${s.visitorId})`,
      conversions: sql<number>`COALESCE(SUM(${s.converted}), 0)`,
      bounces: sql<number>`COALESCE(SUM(${s.isBounce}), 0)`,
      avgSeconds: sql<number>`COALESCE(AVG(${s.activeSeconds}), 0)`,
      avgPages: sql<number>`COALESCE(AVG(${s.pagesCount}), 0)`,
      engagedVisits: engagedExpr
    }).from(s).where(and(gte(s.startedAt, border), noStaffSession)),

    db.select({
      pageviews: sql<number>`COUNT(*)`,
      scroll50: sql<number>`COALESCE(SUM(CASE WHEN ${pv.maxScrollPct} >= 50 THEN 1 ELSE 0 END), 0)`,
      scroll75: sql<number>`COALESCE(SUM(CASE WHEN ${pv.maxScrollPct} >= 75 THEN 1 ELSE 0 END), 0)`,
      scroll100: sql<number>`COALESCE(SUM(CASE WHEN ${pv.maxScrollPct} >= 100 THEN 1 ELSE 0 END), 0)`
    }).from(pv).where(and(gte(pv.enteredAt, border), noStaffPageview)),

    db.select({
      visits: sql<number>`COUNT(DISTINCT ${ev.sessionId})`
    }).from(ev).where(and(
      gte(ev.createdAt, border),
      inArray(ev.type, INTERACTION_EVENT_TYPES),
      noStaffEvent
    )),

    db.select({
      day: sql<string>`DATE(${s.startedAt})`,
      visits: sql<number>`COUNT(*)`,
      engagedVisits: engagedExpr,
      conversions: sql<number>`COALESCE(SUM(${s.converted}), 0)`
    }).from(s)
      .where(and(gte(s.startedAt, border), noStaffSession))
      .groupBy(sql`DATE(${s.startedAt})`),

    db.select({
      day: sql<string>`DATE(${pv.enteredAt})`,
      pageviews: sql<number>`COUNT(*)`
    }).from(pv)
      .where(and(gte(pv.enteredAt, border), noStaffPageview))
      .groupBy(sql`DATE(${pv.enteredAt})`),

    db.select({
      day: sql<string>`DATE(${ev.createdAt})`,
      rage: sql<number>`COALESCE(SUM(CASE WHEN ${ev.type} = ${RAGE_CLICK_EVENT_TYPE} THEN 1 ELSE 0 END), 0)`,
      dead: sql<number>`COALESCE(SUM(CASE WHEN ${ev.type} = ${DEAD_CLICK_EVENT_TYPE} THEN 1 ELSE 0 END), 0)`
    }).from(ev)
      .where(and(gte(ev.createdAt, border), inArray(ev.type, UX_TYPES), noStaffEvent))
      .groupBy(sql`DATE(${ev.createdAt})`),

    db.select({
      channel: s.channel,
      visits: sql<number>`COUNT(*)`,
      engagedVisits: engagedExpr,
      conversions: sql<number>`COALESCE(SUM(${s.converted}), 0)`,
      bounces: sql<number>`COALESCE(SUM(${s.isBounce}), 0)`,
      avgSeconds: sql<number>`COALESCE(AVG(${s.activeSeconds}), 0)`
    }).from(s)
      .where(and(gte(s.startedAt, border), noStaffSession))
      .groupBy(s.channel)
      .orderBy(desc(sql`COUNT(*)`)),

    db.select({
      path: pv.path,
      views: sql<number>`COUNT(*)`,
      visitors: sql<number>`COUNT(DISTINCT ${pv.visitorId})`,
      avgSeconds: sql<number>`COALESCE(AVG(${pv.durationSec}), 0)`,
      avgScroll: sql<number>`COALESCE(AVG(${pv.maxScrollPct}), 0)`,
      scroll50: sql<number>`COALESCE(SUM(CASE WHEN ${pv.maxScrollPct} >= 50 THEN 1 ELSE 0 END), 0)`,
      scroll75: sql<number>`COALESCE(SUM(CASE WHEN ${pv.maxScrollPct} >= 75 THEN 1 ELSE 0 END), 0)`
    }).from(pv)
      .where(and(gte(pv.enteredAt, border), noStaffPageview))
      .groupBy(pv.path)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(40),

    db.select({
      path: s.exitPath,
      exits: sql<number>`COUNT(*)`
    }).from(s)
      .where(and(gte(s.startedAt, border), noStaffSession))
      .groupBy(s.exitPath)
  ])

  const uxTargetExpr = sql<string>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${ev.meta}, '$.target')), '')`

  const [
    pageUxRows,
    uxTotalsRows,
    uxTargetRows,
    errorRows,
    errorTotalRows,
    errorPathRows
  ] = await Promise.all([
    db.select({
      path: ev.path,
      type: ev.type,
      total: sql<number>`COUNT(*)`
    }).from(ev)
      .where(and(gte(ev.createdAt, border), inArray(ev.type, UX_TYPES), noStaffEvent))
      .groupBy(ev.path, ev.type),

    db.select({
      type: ev.type,
      total: sql<number>`COUNT(*)`
    }).from(ev)
      .where(and(gte(ev.createdAt, border), inArray(ev.type, UX_TYPES), noStaffEvent))
      .groupBy(ev.type),

    db.select({
      type: ev.type,
      target: uxTargetExpr,
      total: sql<number>`COUNT(*)`
    }).from(ev)
      .where(and(gte(ev.createdAt, border), inArray(ev.type, UX_TYPES), noStaffEvent))
      .groupBy(ev.type, uxTargetExpr)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(30),

    db.select({
      fingerprint: err.fingerprint,
      message: sql<string>`MAX(${err.message})`,
      source: sql<string | null>`MAX(${err.source})`,
      count: sql<number>`COALESCE(SUM(${err.count}), 0)`,
      sessions: sql<number>`COALESCE(SUM(${err.sessions}), 0)`,
      paths: sql<string>`SUBSTRING(GROUP_CONCAT(DISTINCT ${err.path} ORDER BY ${err.path} SEPARATOR ', '), 1, 500)`,
      browsers: sql<string>`SUBSTRING(GROUP_CONCAT(DISTINCT ${err.browser} ORDER BY ${err.browser} SEPARATOR ', '), 1, 200)`,
      firstSeenAt: sql<string | null>`MIN(${err.firstSeenAt})`,
      lastSeenAt: sql<string | null>`MAX(${err.lastSeenAt})`,
      lastSessionId: sql<string | null>`SUBSTRING_INDEX(GROUP_CONCAT(${err.lastSessionId} ORDER BY ${err.lastSeenAt} DESC, ${err.id} DESC), ',', 1)`,
      lastVisitorId: sql<string | null>`SUBSTRING_INDEX(GROUP_CONCAT(${err.lastVisitorId} ORDER BY ${err.lastSeenAt} DESC, ${err.id} DESC), ',', 1)`
    }).from(err)
      .where(gte(err.day, startDay))
      .groupBy(err.fingerprint)
      .orderBy(desc(sql`SUM(${err.count})`))
      .limit(50),

    db.select({
      total: sql<number>`COALESCE(SUM(${err.count}), 0)`,
      unique: sql<number>`COUNT(DISTINCT ${err.fingerprint})`
    }).from(err).where(gte(err.day, startDay)),

    db.select({
      path: err.path,
      errors: sql<number>`COALESCE(SUM(${err.count}), 0)`
    }).from(err)
      .where(gte(err.day, startDay))
      .groupBy(err.path)
  ])

  const totalsRow = sessionTotalsRows[0]
  const pvRow = pvTotalsRows[0]
  const errorTotalsRow = errorTotalRows[0]

  const visits = num(totalsRow?.visits)
  const conversions = num(totalsRow?.conversions)
  const bounces = num(totalsRow?.bounces)
  const engagedVisits = num(totalsRow?.engagedVisits)
  const pageviews = num(pvRow?.pageviews)
  const interactionVisits = num(interactionRows[0]?.visits)
  const uxByType = new Map(uxTotalsRows.map(r => [r.type, num(r.total)]))

  const totals: BehaviorTotals = {
    visits,
    visitors: num(totalsRow?.visitors),
    engagedVisits,
    engagedRate: pct(engagedVisits, visits),
    avgSeconds: Math.round(num(totalsRow?.avgSeconds)),
    avgPages: round(num(totalsRow?.avgPages), 1),
    conversions,
    conversionRate: pct(conversions, visits),
    bounceRate: pct(bounces, visits),
    pageviews,
    scroll50Rate: pct(num(pvRow?.scroll50), pageviews),
    scroll75Rate: pct(num(pvRow?.scroll75), pageviews),
    scroll100Rate: pct(num(pvRow?.scroll100), pageviews),
    interactionVisits,
    interactionRate: pct(interactionVisits, visits),
    rageClicks: uxByType.get(RAGE_CLICK_EVENT_TYPE) || 0,
    deadClicks: uxByType.get(DEAD_CLICK_EVENT_TYPE) || 0,
    errorsCount: num(errorTotalsRow?.total),
    errorsUnique: num(errorTotalsRow?.unique)
  }

  // Дневная динамика: объединяем визиты, просмотры и UX-события по дню
  const dailyMap = new Map<string, BehaviorDailyPoint>()
  const dayOf = (day: string) => {
    let item = dailyMap.get(day)
    if (!item) {
      item = { day, visits: 0, engagedVisits: 0, conversions: 0, pageviews: 0, rageClicks: 0, deadClicks: 0 }
      dailyMap.set(day, item)
    }
    return item
  }
  for (const row of dailySessionRows) {
    const item = dayOf(String(row.day))
    item.visits = num(row.visits)
    item.engagedVisits = num(row.engagedVisits)
    item.conversions = num(row.conversions)
  }
  for (const row of dailyPvRows) dayOf(String(row.day)).pageviews = num(row.pageviews)
  for (const row of dailyUxRows) {
    const item = dayOf(String(row.day))
    item.rageClicks = num(row.rage)
    item.deadClicks = num(row.dead)
  }

  const channels: BehaviorChannelRow[] = channelRows.map((row) => {
    const channelVisits = num(row.visits)
    return {
      channel: row.channel,
      channelLabel: channelLabel(row.channel),
      visits: channelVisits,
      engagedRate: pct(num(row.engagedVisits), channelVisits),
      avgSeconds: Math.round(num(row.avgSeconds)),
      bounceRate: pct(num(row.bounces), channelVisits),
      conversionRate: pct(num(row.conversions), channelVisits)
    }
  })

  // Страницы: скролл/вовлечённость + проблемные клики + ошибки клиента
  const exitsByPath = new Map(exitRows.map(r => [String(r.path || ''), num(r.exits)]))
  const uxByPath = new Map<string, { rage: number; dead: number }>()
  for (const row of pageUxRows) {
    const key = String(row.path || '')
    const item = uxByPath.get(key) || { rage: 0, dead: 0 }
    if (row.type === RAGE_CLICK_EVENT_TYPE) item.rage += num(row.total)
    else if (row.type === DEAD_CLICK_EVENT_TYPE) item.dead += num(row.total)
    uxByPath.set(key, item)
  }
  const errorsByPath = new Map(errorPathRows.map(r => [String(r.path || ''), num(r.errors)]))

  const pages: BehaviorPageRow[] = pageRows.map((row) => {
    const views = num(row.views)
    const exits = exitsByPath.get(row.path) || 0
    const ux = uxByPath.get(row.path) || { rage: 0, dead: 0 }
    return {
      path: row.path,
      views,
      visitors: num(row.visitors),
      avgSeconds: Math.round(num(row.avgSeconds)),
      avgScroll: Math.round(num(row.avgScroll)),
      scroll50Rate: pct(num(row.scroll50), views),
      scroll75Rate: pct(num(row.scroll75), views),
      exits,
      exitRate: pct(exits, views),
      rageClicks: ux.rage,
      deadClicks: ux.dead,
      errors: errorsByPath.get(row.path) || 0
    }
  }).slice(0, 30)

  const uxTargets: BehaviorUxTargetRow[] = uxTargetRows.map(row => ({
    type: row.type as BehaviorUxTargetRow['type'],
    target: String(row.target || '').trim() || '—',
    total: num(row.total)
  }))

  const errors: BehaviorErrorRow[] = errorRows.map(row => ({
    fingerprint: row.fingerprint,
    message: row.message || '',
    source: row.source || null,
    count: num(row.count),
    sessions: num(row.sessions),
    paths: String(row.paths || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5),
    browsers: String(row.browsers || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 4),
    firstSeenAt: row.firstSeenAt || null,
    lastSeenAt: row.lastSeenAt || null,
    lastSessionId: row.lastSessionId || null,
    lastVisitorId: row.lastVisitorId || null
  }))

  return {
    days,
    totals,
    daily: [...dailyMap.values()].sort((a, b) => a.day.localeCompare(b.day)),
    channels,
    pages,
    uxTargets,
    errors,
    errorsTotal: totals.errorsCount
  }
}

/** Нормализовать результат raw-запроса (mysql2 возвращает [rows, fields]) */
function rawRows<T = Record<string, unknown>>(raw: unknown): T[] {
  if (!Array.isArray(raw)) return []
  const first = raw[0]
  if (Array.isArray(first)) return first as T[]
  return raw as T[]
}

/**
 * Пути пользователей: переходы между страницами внутри визита (LEAD по pageviews),
 * частые маршруты, узлы и связи для Sankey-диаграммы.
 *
 * Виртуальные узлы: '__start__' (вход на сайт) и '__exit__' (выход);
 * малозначимые страницы схлопываются в '__other__', чтобы граф был читаемым.
 * Связи пропускаются через breakFlowCycles: Sankey в ECharts принимает только
 * ациклический граф, обратные переходы в links не попадают (см. droppedLinks).
 */
export async function loadBehaviorFlow(
  days: number,
  options: { excludeStaff?: boolean } = {}
): Promise<BehaviorFlowResponse> {
  const border = periodBorder(days)
  const excludeStaff = options.excludeStaff !== false
  const staffCond = excludeStaff ? sql`AND s.linked_user_id IS NULL` : sql``

  const s = siteVisitorSessions
  const pv = siteVisitorPageviews

  // 1) Переходы A → B (следующая страница визита), 2) маршруты визитов,
  // 3) число визитов с 2+ просмотрами — параллельно с агрегатами страниц.
  const baseFrom = sql`FROM site_visitor_pageviews pv
    INNER JOIN site_visitor_sessions s ON s.id = pv.session_id
    WHERE pv.entered_at >= ${border} ${staffCond}`

  const [transitionRaw, journeyRaw, sessionsWithPathRaw, landingRows, exitRows, viewRows] = await Promise.all([
    db.execute(sql`
      SELECT from_path, to_path,
        COUNT(*) AS sessions,
        COUNT(DISTINCT CASE WHEN converted = 1 THEN session_id END) AS conversions
      FROM (
        SELECT session_id, converted, path AS from_path,
          LEAD(path) OVER (PARTITION BY session_id ORDER BY entered_at, id) AS to_path
        FROM (
          SELECT pv.id, pv.session_id, pv.path, pv.entered_at, s.converted ${baseFrom}
        ) ordered
      ) linked
      WHERE to_path IS NOT NULL
      GROUP BY from_path, to_path
      ORDER BY sessions DESC
      LIMIT 500
    `),
    db.execute(sql`
      SELECT steps, COUNT(*) AS sessions,
        COUNT(DISTINCT CASE WHEN converted = 1 THEN session_id END) AS conversions
      FROM (
        SELECT session_id, MAX(converted) AS converted,
          GROUP_CONCAT(path ORDER BY entered_at, id SEPARATOR '||') AS steps
        FROM (
          SELECT pv.id, pv.session_id, pv.path, pv.entered_at, s.converted ${baseFrom}
        ) ordered
        GROUP BY session_id
        HAVING COUNT(*) >= 2
      ) grouped
      GROUP BY steps
      ORDER BY sessions DESC
      LIMIT 60
    `),
    db.execute(sql`
      SELECT COUNT(*) AS total FROM (
        SELECT pv.session_id ${baseFrom}
        GROUP BY pv.session_id
        HAVING COUNT(*) >= 2
      ) multi
    `),
    db.select({
      path: s.landingPath,
      visits: sql<number>`COUNT(*)`,
      conversions: sql<number>`COALESCE(SUM(${s.converted}), 0)`
    }).from(s)
      .where(and(gte(s.startedAt, border), excludeStaff ? isNull(s.linkedUserId) : undefined))
      .groupBy(s.landingPath),
    db.select({
      path: s.exitPath,
      exits: sql<number>`COUNT(*)`
    }).from(s)
      .where(and(gte(s.startedAt, border), excludeStaff ? isNull(s.linkedUserId) : undefined))
      .groupBy(s.exitPath),
    db.select({
      path: pv.path,
      views: sql<number>`COUNT(*)`
    }).from(pv)
      .innerJoin(s, eq(pv.sessionId, s.id))
      .where(and(gte(pv.enteredAt, border), excludeStaff ? isNull(s.linkedUserId) : undefined))
      .groupBy(pv.path)
  ])

  const rawTransitions = rawRows<{ from_path: string; to_path: string; sessions: number; conversions: number }>(transitionRaw)
  const rawJourneys = rawRows<{ steps: string; sessions: number; conversions: number }>(journeyRaw)
  const sessionsWithPath = num(rawRows<{ total: number }>(sessionsWithPathRaw)[0]?.total)

  // Сумма переходов с каждой страницы — для доли в таблице «Топ переходов»
  const totalsFrom = new Map<string, number>()
  for (const row of rawTransitions) {
    totalsFrom.set(row.from_path, (totalsFrom.get(row.from_path) || 0) + num(row.sessions))
  }

  const transitions: BehaviorTransitionRow[] = rawTransitions.slice(0, 30).map(row => {
    const sessions = num(row.sessions)
    return {
      from: row.from_path,
      to: row.to_path,
      sessions,
      share: pct(sessions, totalsFrom.get(row.from_path) || 0),
      conversions: num(row.conversions)
    }
  })

  // Маршруты: длинные цепочки схлопываем до «вход → … → выход» и пересобираем
  const journeyMap = new Map<string, BehaviorJourneyRow>()
  for (const row of rawJourneys) {
    const steps = String(row.steps || '').split('||').filter(Boolean)
    if (steps.length < 2) continue
    const compact = steps.length > 4
      ? [steps[0]!, steps[1]!, '…', steps[steps.length - 1]!]
      : steps
    const key = compact.join(' → ')
    const existing = journeyMap.get(key)
    if (existing) {
      existing.sessions += num(row.sessions)
      existing.conversions += num(row.conversions)
    } else {
      journeyMap.set(key, {
        steps: compact,
        sessions: num(row.sessions),
        conversions: num(row.conversions)
      })
    }
  }
  const journeys = [...journeyMap.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 15)

  // ── Sankey: узлы и связи ────────────────────────────────────────────────
  const START = '__start__'
  const EXIT = '__exit__'
  const OTHER = '__other__'
  const MAX_MAIN_PATHS = 8

  const weight = new Map<string, number>()
  const bump = (path: string | null | undefined, value: number) => {
    if (!path) return
    weight.set(path, (weight.get(path) || 0) + value)
  }
  for (const row of rawTransitions) {
    bump(row.from_path, num(row.sessions))
    bump(row.to_path, num(row.sessions))
  }
  for (const row of landingRows) bump(row.path, num(row.visits))
  for (const row of exitRows) bump(row.path, num(row.exits))

  const mainPaths = [...weight.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_MAIN_PATHS)
    .map(([path]) => path)
  const mainSet = new Set(mainPaths)
  const collapse = (path: string): string => (mainSet.has(path) ? path : OTHER)

  const linkMap = new Map<string, BehaviorFlowLink>()
  const addLink = (from: string, to: string, sessions: number, conversions = 0) => {
    if (!sessions || from === to) return
    const key = `${from}→${to}`
    const existing = linkMap.get(key)
    if (existing) {
      existing.sessions += sessions
      existing.conversions += conversions
    } else {
      linkMap.set(key, { from, to, sessions, conversions })
    }
  }

  for (const row of landingRows) {
    addLink(START, collapse(String(row.path || '')), num(row.visits), num(row.conversions))
  }
  for (const row of rawTransitions) {
    addLink(
      collapse(row.from_path),
      collapse(row.to_path),
      num(row.sessions),
      num(row.conversions)
    )
  }
  for (const row of exitRows) {
    addLink(collapse(String(row.path || '')), EXIT, num(row.exits))
  }

  // Сначала связи с основными страницами (и вход/выход), затем «прочие»
  const allLinks = [...linkMap.values()]
  const mainLinks = allLinks.filter(l => l.from !== OTHER && l.to !== OTHER)
  const otherLinks = allLinks
    .filter(l => l.from === OTHER || l.to === OTHER)
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 10)
  // Sankey принимает только DAG: обратные переходы (A→B и B→A) и петли через
  // «прочие страницы» замыкают цикл — оставляем сильнейшее направление,
  // отброшенное считаем, чтобы показать это в подписи (полное — в transitions)
  const { links, droppedLinks, droppedSessions } = breakFlowCycles(
    [...mainLinks, ...otherLinks].slice(0, 60)
  )

  const viewsByPath = new Map(viewRows.map(r => [r.path, num(r.views)]))
  const landingsByPath = new Map(landingRows.map(r => [String(r.path || ''), r]))
  const exitsByPath = new Map(exitRows.map(r => [String(r.path || ''), num(r.exits)]))

  const nodes: BehaviorFlowNode[] = []
  const nodeIds = new Set<string>()
  for (const link of links) {
    nodeIds.add(link.from)
    nodeIds.add(link.to)
  }
  if (nodeIds.has(START)) {
    nodes.push({
      id: START,
      label: 'Вход на сайт',
      views: sessionsWithPath,
      landingVisits: num(landingRows.reduce((sum, r) => sum + num(r.visits), 0)),
      exits: 0,
      conversions: 0
    })
  }
  for (const path of mainPaths) {
    if (!nodeIds.has(path)) continue
    const landing = landingsByPath.get(path)
    nodes.push({
      id: path,
      label: path,
      views: viewsByPath.get(path) || 0,
      landingVisits: num(landing?.visits),
      exits: exitsByPath.get(path) || 0,
      conversions: num(landing?.conversions)
    })
  }
  if (nodeIds.has(OTHER)) {
    nodes.push({ id: OTHER, label: 'Другие страницы', views: 0, landingVisits: 0, exits: 0, conversions: 0 })
  }
  if (nodeIds.has(EXIT)) {
    nodes.push({
      id: EXIT,
      label: 'Выход',
      views: 0,
      landingVisits: 0,
      exits: num(exitRows.reduce((sum, r) => sum + num(r.exits), 0)),
      conversions: 0
    })
  }

  return { days, nodes, links, transitions, journeys, sessionsWithPath, droppedLinks, droppedSessions }
}

/**
 * Поведение одной страницы: карта кликов и цели, карта скролла (кривая достижения
 * + секции-ориентиры), проблемные клики, ошибки клиента, поля форм и поле отвала.
 */
export async function loadBehaviorPage(
  rawPath: string,
  days: number,
  options: { device?: unknown; excludeStaff?: boolean } = {}
): Promise<BehaviorPageResponse> {
  const path = normalizePath(rawPath)
  const border = periodBorder(days)
  const startDay = periodStartDate(days)
  const device = normalizeBehaviorDevice(options.device)
  const excludeStaff = options.excludeStaff !== false

  const s = siteVisitorSessions
  const pv = siteVisitorPageviews
  const ev = siteVisitorEvents
  const err = siteClientErrorsDaily

  // Секции-ориентиры страницы (последняя схема; при фильтре по устройству — его)
  const landmarkRows = await db.select({
    landmarks: sitePageLandmarks.landmarks
  }).from(sitePageLandmarks)
    .where(and(
      eq(sitePageLandmarks.path, path),
      device ? eq(sitePageLandmarks.deviceType, device) : undefined
    ))
    .orderBy(desc(sitePageLandmarks.updatedAt))
    .limit(1)

  const landmarks = (landmarkRows[0]?.landmarks || []) as BehaviorLandmark[]

  // Кривая достижения скролла: 20 уровней (5..100%) + точки ориентиров
  const levels = scrollReachLevels(5)
  const reachSelect: Record<string, unknown> = { views: sql<number>`COUNT(*)` }
  for (const pct of levels) {
    reachSelect[`l${pct}`] = sql<number>`COALESCE(SUM(CASE WHEN ${pv.maxScrollPct} >= ${pct} THEN 1 ELSE 0 END), 0)`
  }
  landmarks.forEach((landmark, index) => {
    const top = Math.min(100, Math.max(0, Math.round(Number(landmark.top) || 0)))
    reachSelect[`m${index}`] = sql<number>`COALESCE(SUM(CASE WHEN ${pv.maxScrollPct} >= ${top} THEN 1 ELSE 0 END), 0)`
  })

  const noStaffSessionJoin = excludeStaff ? isNull(s.linkedUserId) : undefined
  const uxTargetExpr = sql<string>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${ev.meta}, '$.target')), '')`

  const [pvRows, clickRows, targetRows, uxRows] = await Promise.all([
    db.select(reachSelect as Record<string, any>)
      .from(pv)
      .innerJoin(s, eq(pv.sessionId, s.id))
      .where(and(eq(pv.path, path), gte(pv.enteredAt, border), noStaffSessionJoin)),

    db.select({
      x: siteClickDaily.xBucket,
      y: siteClickDaily.yBucket,
      clicks: sql<number>`COALESCE(SUM(${siteClickDaily.clicks}), 0)`
    }).from(siteClickDaily)
      .where(and(
        eq(siteClickDaily.path, path),
        gte(siteClickDaily.day, startDay),
        device ? eq(siteClickDaily.deviceType, device) : undefined
      ))
      .groupBy(siteClickDaily.xBucket, siteClickDaily.yBucket)
      .orderBy(desc(sql`SUM(${siteClickDaily.clicks})`))
      .limit(400),

    db.select({
      label: siteClickTargetDaily.label,
      clicks: sql<number>`COALESCE(SUM(${siteClickTargetDaily.clicks}), 0)`
    }).from(siteClickTargetDaily)
      .where(and(
        eq(siteClickTargetDaily.path, path),
        gte(siteClickTargetDaily.day, startDay),
        device ? eq(siteClickTargetDaily.deviceType, device) : undefined
      ))
      .groupBy(siteClickTargetDaily.label)
      .orderBy(desc(sql`SUM(${siteClickTargetDaily.clicks})`))
      .limit(20),

    db.select({
      type: ev.type,
      target: uxTargetExpr,
      total: sql<number>`COUNT(*)`
    }).from(ev)
      .innerJoin(s, eq(ev.sessionId, s.id))
      .where(and(
        eq(ev.path, path),
        gte(ev.createdAt, border),
        inArray(ev.type, UX_TYPES),
        noStaffSessionJoin
      ))
      .groupBy(ev.type, uxTargetExpr)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(20)
  ])

  const sourceExpr = sql<string>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${ev.meta}, '$.source')), '')`
  const fieldExpr = sql<string>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${ev.meta}, '$.field')), '')`
  const staffCond = excludeStaff ? sql`AND s.linked_user_id IS NULL` : sql``

  const [errorRows, formFieldRows, dropoffRaw] = await Promise.all([
    db.select({
      fingerprint: err.fingerprint,
      message: sql<string>`MAX(${err.message})`,
      source: sql<string | null>`MAX(${err.source})`,
      count: sql<number>`COALESCE(SUM(${err.count}), 0)`,
      sessions: sql<number>`COALESCE(SUM(${err.sessions}), 0)`,
      lastSeenAt: sql<string | null>`MAX(${err.lastSeenAt})`,
      lastSessionId: sql<string | null>`SUBSTRING_INDEX(GROUP_CONCAT(${err.lastSessionId} ORDER BY ${err.lastSeenAt} DESC, ${err.id} DESC), ',', 1)`,
      lastVisitorId: sql<string | null>`SUBSTRING_INDEX(GROUP_CONCAT(${err.lastVisitorId} ORDER BY ${err.lastSeenAt} DESC, ${err.id} DESC), ',', 1)`
    }).from(err)
      .where(and(eq(err.path, path), gte(err.day, startDay)))
      .groupBy(err.fingerprint)
      .orderBy(desc(sql`SUM(${err.count})`))
      .limit(20),

    db.select({
      source: sourceExpr,
      field: fieldExpr,
      focuses: sql<number>`COALESCE(SUM(CASE WHEN ${ev.type} = ${FORM_FIELD_FOCUS_EVENT_TYPE} THEN 1 ELSE 0 END), 0)`,
      errors: sql<number>`COALESCE(SUM(CASE WHEN ${ev.type} = ${FORM_FIELD_ERROR_EVENT_TYPE} THEN 1 ELSE 0 END), 0)`
    }).from(ev)
      .innerJoin(s, eq(ev.sessionId, s.id))
      .where(and(
        eq(ev.path, path),
        gte(ev.createdAt, border),
        inArray(ev.type, [FORM_FIELD_FOCUS_EVENT_TYPE, FORM_FIELD_ERROR_EVENT_TYPE]),
        excludeStaff ? isNull(s.linkedUserId) : undefined
      ))
      .groupBy(sourceExpr, fieldExpr)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(60),

    // Поле отвала: визиты, где фокусировались на поле формы на этой странице,
    // но форма в визите так и не была отправлена. Берём последнее поле по времени.
    db.execute(sql`
      SELECT source, field, COUNT(*) AS sessions FROM (
        SELECT session_id,
          SUBSTRING_INDEX(GROUP_CONCAT(source ORDER BY created_at DESC, id DESC SEPARATOR '||'), '||', 1) AS source,
          SUBSTRING_INDEX(GROUP_CONCAT(field ORDER BY created_at DESC, id DESC SEPARATOR '||'), '||', 1) AS field
        FROM (
          SELECT ev.id, ev.session_id, ev.created_at,
            COALESCE(JSON_UNQUOTE(JSON_EXTRACT(ev.meta, '$.source')), '') AS source,
            COALESCE(JSON_UNQUOTE(JSON_EXTRACT(ev.meta, '$.field')), '') AS field
          FROM site_visitor_events ev
          INNER JOIN site_visitor_sessions s ON s.id = ev.session_id
          WHERE ev.path = ${path} AND ev.created_at >= ${border}
            AND ev.type IN (${FORM_FIELD_FOCUS_EVENT_TYPE}, ${FORM_FIELD_ERROR_EVENT_TYPE})
            ${staffCond}
            AND NOT EXISTS (
              SELECT 1 FROM site_visitor_events sub
              WHERE sub.session_id = ev.session_id AND sub.type = ${LEAD_EVENT_TYPE}
            )
        ) x
        GROUP BY session_id
      ) t
      WHERE field <> ''
      GROUP BY source, field
      ORDER BY sessions DESC
      LIMIT 20
    `)
  ])

  const pvRow = (pvRows[0] || {}) as Record<string, unknown>
  const views = num(pvRow.views)

  const scrollReach = levels.map(pctValue => ({
    pct: pctValue,
    share: pct(num(pvRow[`l${pctValue}`]), views)
  }))

  const landmarkReach: BehaviorLandmarkReach[] = landmarks.map((landmark, index) => {
    const reachedViews = num(pvRow[`m${index}`])
    return {
      id: landmark.id,
      label: landmark.label,
      top: landmark.top,
      ...(landmark.docTop === undefined ? {} : { docTop: landmark.docTop }),
      reachedViews,
      reachPct: pct(reachedViews, views)
    }
  })

  const dropoffRows = rawRows<{ source: string; field: string; sessions: number }>(dropoffRaw)

  return {
    path,
    days,
    device: device || 'all',
    views,
    clickMap: normalizeClickCells(clickRows.map(row => ({
      x: num(row.x),
      y: num(row.y),
      clicks: num(row.clicks)
    }))),
    clickTargets: targetRows.map(row => ({ label: row.label, clicks: num(row.clicks) })),
    landmarks: landmarks.map(l => ({
      id: l.id,
      label: l.label,
      top: l.top,
      ...(l.docTop === undefined ? {} : { docTop: l.docTop })
    })),
    scrollReach,
    landmarkReach,
    ux: uxRows.map(row => ({
      type: row.type as 'rage_click' | 'dead_click',
      target: String(row.target || '').trim() || '—',
      total: num(row.total)
    })),
    errors: errorRows.map(row => ({
      fingerprint: row.fingerprint,
      message: row.message || '',
      source: row.source || null,
      count: num(row.count),
      sessions: num(row.sessions),
      lastSeenAt: row.lastSeenAt || null,
      lastSessionId: row.lastSessionId || null,
      lastVisitorId: row.lastVisitorId || null
    })),
    formFields: formFieldRows.map(row => ({
      source: row.source || '',
      field: row.field || '',
      focuses: num(row.focuses),
      errors: num(row.errors)
    })),
    formDropoff: dropoffRows.map(row => ({
      source: String(row.source || ''),
      field: String(row.field || ''),
      sessions: num(row.sessions)
    }))
  }
}


