// server/services/analytics/site.ts
/**
 * 👥 Агрегаты поведения на сайте из БД (site_visitor_*) — сторона «онлайн».
 *
 * Считаем по страницам и по дням, чтобы сложить с данными Яндекса в сквозную
 * аналитику. Визиты сотрудников (linked_user_id заполняется при логине) по
 * умолчанию исключаются — как в /api/visitors/stats.
 */
import { and, eq, gte, isNotNull, isNull, notInArray, sql } from 'drizzle-orm'
import { db } from '../../db'
import { siteVisitorPageviews, siteVisitorSessions } from '../../db/schema'
import { num, periodBorder } from './common'

/** Агрегат онлайна по странице: как landing, так и как страница просмотра */
export interface SitePathAggregate {
  views: number
  visitors: number
  landingVisits: number
  organicVisits: number
  bounces: number
  conversions: number
  avgSeconds: number
  avgScroll: number
  exits: number
}

/** Агрегат онлайна по дню */
export interface SiteDailyAggregate {
  day: string
  views: number
  visits: number
  organicVisits: number
  conversions: number
}

export interface SiteLoadOptions {
  excludeStaff?: boolean
  path?: string
  /** Заранее загруженный список id «своих» визитов (чтобы не запрашивать дважды) */
  staffSessionIds?: string[]
}

/** Id визитов сотрудников (для исключения из просмотров/событий) */
export async function loadStaffSessionIds(): Promise<string[]> {
  const rows = await db
    .select({ id: siteVisitorSessions.id })
    .from(siteVisitorSessions)
    .where(isNotNull(siteVisitorSessions.linkedUserId))
  return rows.map(row => row.id)
}

/** Агрегаты онлайна по страницам за период */
export async function loadSitePathAggregates(
  days: number,
  options: SiteLoadOptions = {}
): Promise<Map<string, SitePathAggregate>> {
  const border = periodBorder(days)
  const excludeStaff = options.excludeStaff !== false
  const path = options.path
  const staffSessionIds = excludeStaff
    ? (options.staffSessionIds ?? await loadStaffSessionIds())
    : []

  const s = siteVisitorSessions
  const pv = siteVisitorPageviews
  const noStaffSession = excludeStaff ? isNull(s.linkedUserId) : undefined
  const noStaffPageview = excludeStaff && staffSessionIds.length
    ? notInArray(pv.sessionId, staffSessionIds)
    : undefined

  const [viewRows, sessionRows, exitRows] = await Promise.all([
    db
      .select({
        path: pv.path,
        views: sql<number>`COUNT(*)`,
        visitors: sql<number>`COUNT(DISTINCT ${pv.visitorId})`,
        avgSeconds: sql<number>`COALESCE(AVG(${pv.durationSec}), 0)`,
        avgScroll: sql<number>`COALESCE(AVG(${pv.maxScrollPct}), 0)`,
      })
      .from(pv)
      .where(and(gte(pv.enteredAt, border), path ? eq(pv.path, path) : undefined, noStaffPageview))
      .groupBy(pv.path),

    db
      .select({
        path: s.landingPath,
        landingVisits: sql<number>`COUNT(*)`,
        organicVisits: sql<number>`COALESCE(SUM(CASE WHEN ${s.channel} = 'organic_yandex' THEN 1 ELSE 0 END), 0)`,
        bounces: sql<number>`COALESCE(SUM(${s.isBounce}), 0)`,
        conversions: sql<number>`COALESCE(SUM(${s.converted}), 0)`,
      })
      .from(s)
      .where(and(gte(s.startedAt, border), path ? eq(s.landingPath, path) : undefined, noStaffSession))
      .groupBy(s.landingPath),

    db
      .select({
        path: s.exitPath,
        exits: sql<number>`COUNT(*)`,
      })
      .from(s)
      .where(and(gte(s.startedAt, border), path ? eq(s.exitPath, path) : undefined, noStaffSession))
      .groupBy(s.exitPath),
  ])

  const map = new Map<string, SitePathAggregate>()
  const get = (key: string): SitePathAggregate => {
    let item = map.get(key)
    if (!item) {
      item = {
        views: 0, visitors: 0, landingVisits: 0, organicVisits: 0,
        bounces: 0, conversions: 0, avgSeconds: 0, avgScroll: 0, exits: 0,
      }
      map.set(key, item)
    }
    return item
  }

  for (const row of viewRows) {
    if (!row.path) continue
    const item = get(row.path)
    item.views = num(row.views)
    item.visitors = num(row.visitors)
    item.avgSeconds = num(row.avgSeconds)
    item.avgScroll = num(row.avgScroll)
  }
  for (const row of sessionRows) {
    if (!row.path) continue
    const item = get(row.path)
    item.landingVisits = num(row.landingVisits)
    item.organicVisits = num(row.organicVisits)
    item.bounces = num(row.bounces)
    item.conversions = num(row.conversions)
  }
  for (const row of exitRows) {
    if (!row.path) continue
    get(row.path).exits = num(row.exits)
  }

  return map
}

/** Уникальные посетители за период (по просмотрам страниц) */
export async function loadSiteVisitorsTotal(
  days: number,
  options: SiteLoadOptions = {}
): Promise<number> {
  const border = periodBorder(days)
  const excludeStaff = options.excludeStaff !== false
  const path = options.path
  const staffSessionIds = excludeStaff
    ? (options.staffSessionIds ?? await loadStaffSessionIds())
    : []
  const pv = siteVisitorPageviews
  const noStaffPageview = excludeStaff && staffSessionIds.length
    ? notInArray(pv.sessionId, staffSessionIds)
    : undefined

  const [row] = await db
    .select({ visitors: sql<number>`COUNT(DISTINCT ${pv.visitorId})` })
    .from(pv)
    .where(and(gte(pv.enteredAt, border), path ? eq(pv.path, path) : undefined, noStaffPageview))

  return num(row?.visitors)
}

/** Дневная динамика онлайна (всего по сайту или по одной странице) */
export async function loadSiteDaily(
  days: number,
  options: SiteLoadOptions = {}
): Promise<Map<string, SiteDailyAggregate>> {
  const border = periodBorder(days)
  const excludeStaff = options.excludeStaff !== false
  const path = options.path
  const staffSessionIds = excludeStaff
    ? (options.staffSessionIds ?? await loadStaffSessionIds())
    : []

  const s = siteVisitorSessions
  const pv = siteVisitorPageviews
  const noStaffSession = excludeStaff ? isNull(s.linkedUserId) : undefined
  const noStaffPageview = excludeStaff && staffSessionIds.length
    ? notInArray(pv.sessionId, staffSessionIds)
    : undefined

  const [viewRows, sessionRows] = await Promise.all([
    db
      .select({
        day: sql<string>`DATE(${pv.enteredAt})`,
        views: sql<number>`COUNT(*)`,
      })
      .from(pv)
      .where(and(gte(pv.enteredAt, border), path ? eq(pv.path, path) : undefined, noStaffPageview))
      .groupBy(sql`DATE(${pv.enteredAt})`),

    db
      .select({
        day: sql<string>`DATE(${s.startedAt})`,
        visits: sql<number>`COUNT(*)`,
        organicVisits: sql<number>`COALESCE(SUM(CASE WHEN ${s.channel} = 'organic_yandex' THEN 1 ELSE 0 END), 0)`,
        conversions: sql<number>`COALESCE(SUM(${s.converted}), 0)`,
      })
      .from(s)
      .where(and(gte(s.startedAt, border), path ? eq(s.landingPath, path) : undefined, noStaffSession))
      .groupBy(sql`DATE(${s.startedAt})`),
  ])

  const map = new Map<string, SiteDailyAggregate>()
  const get = (day: string): SiteDailyAggregate => {
    let item = map.get(day)
    if (!item) {
      item = { day, views: 0, visits: 0, organicVisits: 0, conversions: 0 }
      map.set(day, item)
    }
    return item
  }

  for (const row of viewRows) get(String(row.day)).views = num(row.views)
  for (const row of sessionRows) {
    const item = get(String(row.day))
    item.visits = num(row.visits)
    item.organicVisits = num(row.organicVisits)
    item.conversions = num(row.conversions)
  }

  return map
}
