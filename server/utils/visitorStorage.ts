// server/utils/visitorStorage.ts
/**
 * 🗄️ Запись аналитики посетителей в БД (flush из памяти реестра) и очистка.
 *
 * Схема вызова: плагин server/plugins/visitor-flush.ts раз в минуту вызывает
 * flushVisitorsToDb(): реестр отдаёт пачку снимков, мы делаем upsert визитов и
 * вставляем накопленные просмотры/события.
 */

import { db } from '../db'
import {
  siteVisitors,
  siteVisitorSessions,
  siteVisitorPageviews,
  siteVisitorEvents,
  siteClickDaily,
  siteClickTargetDaily,
  sitePageLandmarks,
  siteClientErrorsDaily
} from '../db/schema'
import { eq, lt, sql } from 'drizzle-orm'
import { formatMySQLDate } from './sessions'
import { requeueFailedBatch, takeFlushBatch } from './visitorRegistry'
import type { VisitSnapshot } from './visitorSnapshot'

/** Сколько дней хранить сырые просмотры и события (визиты хранятся дольше) */
export const RAW_RETENTION_DAYS = 90
/** Сколько дней хранить дневные агрегаты UX (клики, цели, ошибки клиента) */
export const UX_AGGREGATE_RETENTION_DAYS = 180
/** Сколько дней хранить схемы секций страниц (карта скролла) */
export const LANDMARKS_RETENTION_DAYS = 180

/** Размер чанка при пакетном upsert агрегатов (строк за запрос) */
const AGGREGATE_CHUNK_SIZE = 200

/** День 'YYYY-MM-DD' (МСК, как все datetime в проекте) */
function dayKey(iso: string): string {
  return formatMySQLDate(new Date(iso)).slice(0, 10)
}

/** ISO → 'YYYY-MM-DD HH:mm:ss' (МСК, как в остальных таблицах проекта) */
function toDb(iso: string): string {
  return formatMySQLDate(new Date(iso))
}

/**
 * История посетителя из БД (сколько визитов было раньше, когда впервые пришёл).
 * Нужна, когда посетителя нет в памяти (после рестарта или долгого отсутствия).
 */
export async function getVisitorHistory(visitorId: string): Promise<{ visitsCount: number; firstSeenAt: string } | null> {
  try {
    const rows = await db
      .select({ visitsCount: siteVisitors.visitsCount, firstSeenAt: siteVisitors.firstSeenAt })
      .from(siteVisitors)
      .where(eq(siteVisitors.id, visitorId))
      .limit(1)
    const row = rows[0]
    if (!row) return null
    // datetime в режиме string хранит локальное время без зоны (процесс тоже в МСК)
    const parsed = new Date(String(row.firstSeenAt).replace(' ', 'T'))
    const iso = Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString()
    return { visitsCount: row.visitsCount, firstSeenAt: iso }
  } catch (error) {
    console.error('[VisitorStorage] ❌ Не удалось получить историю посетителя:', error)
    return null
  }
}

async function writeVisitor(snap: VisitSnapshot): Promise<void> {
  const v = snap.visitor
  await db.insert(siteVisitors).values({
    id: v.id,
    firstSeenAt: toDb(v.firstSeenAt),
    lastSeenAt: toDb(v.lastSeenAt),
    visitsCount: v.visitNumber,
    firstChannel: v.channel,
    firstReferrerHost: v.referrerHost,
    firstUtmSource: v.utmSource,
    firstUtmMedium: v.utmMedium,
    firstUtmCampaign: v.utmCampaign,
    firstLandingPath: v.landingPath,
    ymClientId: v.ymClientId,
    hasConverted: v.converted,
    linkedUserId: v.linkedUserId
  }).onDuplicateKeyUpdate({
    set: {
      lastSeenAt: toDb(v.lastSeenAt),
      visitsCount: sql`GREATEST(${siteVisitors.visitsCount}, ${v.visitNumber})`,
      hasConverted: sql`GREATEST(${siteVisitors.hasConverted}, ${v.converted ? 1 : 0})`,
      linkedUserId: sql`COALESCE(${siteVisitors.linkedUserId}, ${v.linkedUserId})`,
      ymClientId: sql`COALESCE(${v.ymClientId}, ${siteVisitors.ymClientId})`
    }
  })
}

async function writeSession(snap: VisitSnapshot): Promise<void> {
  const s = snap.session
  const values = {
    id: s.id,
    visitorId: s.visitorId,
    visitNumber: s.visitNumber,
    startedAt: toDb(s.startedAt),
    lastActivityAt: toDb(s.lastActivityAt),
    endedAt: s.endedAt ? toDb(s.endedAt) : null,
    activeSeconds: s.activeSeconds,
    pagesCount: s.pagesCount,
    eventsCount: s.eventsCount,
    isBounce: s.isBounce,
    converted: s.converted,
    linkedUserId: s.linkedUserId,
    landingPath: s.landingPath,
    exitPath: s.exitPath,
    referrerHost: s.referrerHost,
    referrerType: s.referrerType,
    channel: s.channel,
    utmSource: s.utmSource,
    utmMedium: s.utmMedium,
    utmCampaign: s.utmCampaign,
    utmTerm: s.utmTerm,
    utmContent: s.utmContent,
    yclid: s.yclid,
    gclid: s.gclid,
    ipHash: s.ipHash,
    country: s.country,
    region: s.region,
    city: s.city,
    deviceType: s.deviceType,
    os: s.os,
    browser: s.browser,
    screenW: s.screenW,
    screenH: s.screenH,
    viewportW: s.viewportW,
    viewportH: s.viewportH,
    language: s.language,
    timezone: s.timezone,
    userAgent: s.userAgent,
    isBot: s.isBot
  }

  await db.insert(siteVisitorSessions).values(values).onDuplicateKeyUpdate({
    set: {
      lastActivityAt: values.lastActivityAt,
      endedAt: values.endedAt,
      activeSeconds: s.activeSeconds,
      pagesCount: s.pagesCount,
      eventsCount: s.eventsCount,
      isBounce: s.isBounce,
      converted: s.converted,
      linkedUserId: sql`COALESCE(${siteVisitorSessions.linkedUserId}, ${s.linkedUserId})`,
      exitPath: s.exitPath,
      country: s.country,
      region: s.region,
      city: s.city,
      screenW: s.screenW,
      screenH: s.screenH,
      viewportW: s.viewportW,
      viewportH: s.viewportH,
      language: s.language,
      timezone: s.timezone,
      userAgent: s.userAgent,
      isBot: s.isBot
    }
  })
}

/** Разбить массив на чанки (для пакетного upsert агрегатов) */
function chunked<T>(rows: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size))
  return chunks
}

/**
 * Записать UX-агрегаты визита в БД (клики, цели кликов, ориентиры, ошибки клиента).
 *
 * - Визиты сотрудников (linked_user_id) и боты в агрегаты не попадают: в этих
 *   таблицах нет session_id, поэтому исключить их на этапе чтения нельзя.
 * - Счётчики инкрементируются через ON DUPLICATE KEY UPDATE ... VALUES(col):
 *   одинаковые ячейки из разных визитов суммируются одним запросом на чанк.
 */
async function writeUxAggregates(snap: VisitSnapshot): Promise<void> {
  const s = snap.session
  if (s.linkedUserId) return
  if (s.isBot) return

  const device = s.deviceType || 'unknown'

  if (snap.clicks.length) {
    // День — по последней активности визита (агрегаты суточные; визит через полночь — редкость)
    const day = dayKey(s.lastActivityAt)
    const rows = snap.clicks.map(c => ({
      day,
      path: c.path,
      deviceType: device,
      xBucket: c.x,
      yBucket: c.y,
      clicks: c.clicks
    }))
    for (const chunk of chunked(rows, AGGREGATE_CHUNK_SIZE)) {
      await db.insert(siteClickDaily).values(chunk).onDuplicateKeyUpdate({
        set: { clicks: sql.raw('`clicks` + VALUES(`clicks`)') }
      })
    }
  }

  if (snap.clickTargets.length) {
    const day = dayKey(s.lastActivityAt)
    const rows = snap.clickTargets.map(t => ({
      day,
      path: t.path,
      deviceType: device,
      label: t.label.slice(0, 120),
      clicks: t.clicks
    }))
    for (const chunk of chunked(rows, AGGREGATE_CHUNK_SIZE)) {
      await db.insert(siteClickTargetDaily).values(chunk).onDuplicateKeyUpdate({
        set: { clicks: sql.raw('`clicks` + VALUES(`clicks`)') }
      })
    }
  }

  if (snap.landmarks.length) {
    const rows = snap.landmarks.map(l => ({
      path: l.path,
      deviceType: device,
      landmarks: l.items,
      updatedAt: toDb(l.updatedAt)
    }))
    for (const chunk of chunked(rows, AGGREGATE_CHUNK_SIZE)) {
      await db.insert(sitePageLandmarks).values(chunk).onDuplicateKeyUpdate({
        set: {
          landmarks: sql.raw('VALUES(`landmarks`)'),
          updatedAt: sql.raw('VALUES(`updated_at`)')
        }
      })
    }
  }

  if (snap.errors.length) {
    const browser = s.browser ? String(s.browser).slice(0, 40) : null
    const rows = snap.errors.map(e => ({
      day: dayKey(e.createdAt),
      fingerprint: e.fingerprint,
      path: e.path,
      message: e.message.slice(0, 500),
      source: e.source ? e.source.slice(0, 300) : null,
      deviceType: device,
      browser,
      count: 1,
      sessions: 1,
      sampleStack: e.stack,
      lastSessionId: s.id,
      lastVisitorId: s.visitorId,
      firstSeenAt: toDb(e.createdAt),
      lastSeenAt: toDb(e.createdAt)
    }))
    for (const chunk of chunked(rows, AGGREGATE_CHUNK_SIZE)) {
      await db.insert(siteClientErrorsDaily).values(chunk).onDuplicateKeyUpdate({
        set: {
          count: sql.raw('`count` + VALUES(`count`)'),
          sessions: sql.raw('`sessions` + VALUES(`sessions`)'),
          message: sql.raw('VALUES(`message`)'),
          source: sql.raw('VALUES(`source`)'),
          browser: sql.raw('VALUES(`browser`)'),
          sampleStack: sql.raw('COALESCE(`sample_stack`, VALUES(`sample_stack`))'),
          lastSessionId: sql.raw('VALUES(`last_session_id`)'),
          lastVisitorId: sql.raw('VALUES(`last_visitor_id`)'),
          lastSeenAt: sql.raw('VALUES(`last_seen_at`)')
        }
      })
    }
  }
}

async function writeSnapshot(snap: VisitSnapshot): Promise<void> {
  const s = snap.session

  await writeVisitor(snap)
  await writeSession(snap)

  // Просмотры страниц и события (каждая строка пишется один раз — очередь очищается в buildSnapshot)
  if (snap.pageviews.length) {
    await db.insert(siteVisitorPageviews).values(snap.pageviews.map(p => ({
      sessionId: s.id,
      visitorId: s.visitorId,
      path: p.path,
      enteredAt: toDb(p.enteredAt),
      durationSec: p.durationSec,
      maxScrollPct: p.maxScrollPct
    })))
  }
  if (snap.events.length) {
    await db.insert(siteVisitorEvents).values(snap.events.map(e => ({
      sessionId: s.id,
      visitorId: s.visitorId,
      type: e.type,
      path: e.path,
      meta: e.meta,
      createdAt: toDb(e.createdAt)
    })))
  }

  // UX-агрегаты: клики, цели кликов, ориентиры страниц, ошибки клиента.
  // Пишем ПОСЛЕДНИМИ и изолированно: сбой агрегатов (например, миграция ещё не
  // применена или дедлок на upsert) не должен отправлять снимок в повторный flush —
  // иначе pageviews/events вставятся дважды, а завершённый визит потеряется.
  try {
    await writeUxAggregates(snap)
  } catch (error) {
    console.error('[VisitorStorage] ❌ Ошибка записи UX-агрегатов:', error)
  }
}

/**
 * Сбросить накопленное в реестре в БД.
 * @returns количество записанных снимков
 */
export async function flushVisitorsToDb(opts: { finishAll?: boolean } = {}): Promise<number> {
  const batch = takeFlushBatch(Date.now(), opts)
  if (!batch.length) return 0

  const failed: VisitSnapshot[] = []
  let written = 0

  for (const snap of batch) {
    try {
      await writeSnapshot(snap)
      written++
    } catch (error) {
      failed.push(snap)
      console.error('[VisitorStorage] ❌ Ошибка записи визита:', error)
    }
  }

  if (failed.length) requeueFailedBatch(failed)
  return written
}

function affectedRows(result: unknown): number {
  return Number((result as any)?.[0]?.affectedRows ?? 0)
}

/** Удалить сырые просмотры/события и устаревшие UX-агрегаты */
export async function cleanupOldVisitorData(days: number = RAW_RETENTION_DAYS): Promise<number> {
  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const border = formatMySQLDate(new Date(now - days * dayMs))
  const pv = await db.delete(siteVisitorPageviews).where(lt(siteVisitorPageviews.enteredAt, border))
  const ev = await db.delete(siteVisitorEvents).where(lt(siteVisitorEvents.createdAt, border))

  // UX-агрегаты храним дольше сырых данных (по дням) — чтобы были тренды
  const uxDays = Math.max(days, UX_AGGREGATE_RETENTION_DAYS)
  const uxBorderDay = formatMySQLDate(new Date(now - uxDays * dayMs)).slice(0, 10)
  const clicks = await db.delete(siteClickDaily).where(lt(siteClickDaily.day, uxBorderDay))
  const targets = await db.delete(siteClickTargetDaily).where(lt(siteClickTargetDaily.day, uxBorderDay))
  const errors = await db.delete(siteClientErrorsDaily).where(lt(siteClientErrorsDaily.day, uxBorderDay))

  const landmarksBorder = formatMySQLDate(new Date(now - Math.max(days, LANDMARKS_RETENTION_DAYS) * dayMs))
  const landmarks = await db.delete(sitePageLandmarks).where(lt(sitePageLandmarks.updatedAt, landmarksBorder))

  return (
    affectedRows(pv) + affectedRows(ev) + affectedRows(clicks) +
    affectedRows(targets) + affectedRows(errors) + affectedRows(landmarks)
  )
}

