// server/utils/visitorTypes.ts
/**
 * Типы и константы аналитики посетителей публичного сайта.
 * Используются реестром (visitorRegistry.ts) и записью в БД (visitorStorage.ts).
 */

import type { VisitorDeviceType } from './userAgent'
import type { ReferrerType, TrafficChannel } from './trafficSource'
import type { ClickBucketRow, ClickTargetRow, ClientErrorRow, LandmarkRow } from './visitorUx'

// ============================================
// КОНСТАНТЫ
// ============================================

/** Посетитель «онлайн», если активная вкладка пинговала не позже этого окна */
export const VISITOR_ONLINE_MS = 60 * 1000

/** Сколько без пингов посетитель ещё виден в живом списке (как «простой») */
export const VISITOR_TTL_MS = 5 * 60 * 1000

/** Визит завершается после стольких мс без активности */
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000

/** Предохранитель памяти: максимум одновременно открытых визитов */
export const MAX_VISITORS = 2000

/** Отказ: один просмотр, меньше стольки секунд активного времени и без событий */
export const BOUNCE_MAX_SEC = 10

/** Лимит накопленных (ещё не сброшенных в БД) просмотров/событий на визит */
export const MAX_PENDING = 500

// Допустимые типы событий и правило конверсии — единый источник истины в shared/.
import type { VisitorEventType } from 'shared/constants/visitorEvents'

export {
  VISITOR_EVENT_TYPES as ALLOWED_EVENT_TYPES,
  VISITOR_EVENT_TYPES,
  CONVERSION_EVENT_TYPES,
  ENGAGEMENT_EVENT_TYPES,
  LEAD_EVENT_TYPE,
  FORM_OPEN_EVENT_TYPE,
  CTA_CLICK_EVENT_TYPE,
  FORM_VIEW_EVENT_TYPE,
  FORM_FOCUS_EVENT_TYPE,
  FORM_TYPING_EVENT_TYPE,
  FORM_FIELD_FOCUS_EVENT_TYPE,
  FORM_FIELD_ERROR_EVENT_TYPE,
  RAGE_CLICK_EVENT_TYPE,
  DEAD_CLICK_EVENT_TYPE,
  FORM_MICRO_EVENT_TYPES,
  FORM_FIELD_EVENT_TYPES,
  IMPRESSION_EVENT_TYPES,
  UX_EVENT_TYPES,
  NON_ACTION_EVENT_TYPES,
  VISITOR_EVENT_LABELS,
  isVisitorEventType,
  isConversionEvent,
  isLeadEvent,
  isFormMicroEvent,
  isFormFieldEvent,
  isImpressionEvent,
  isUxEvent,
  isNonActionEvent,
  eventGroupOf,
  visitorEventLabel,
  type VisitorEventType,
  type VisitorEventGroup
} from 'shared/constants/visitorEvents'

/** Формат visitor_id, который генерирует клиент (app/composables/useVisitorTracker.ts) */
export const VISITOR_ID_REGEX = /^v_[A-Za-z0-9_-]{8,60}$/

// ============================================
// ТИПЫ
// ============================================

export type VisitorStatus = 'online' | 'idle'

export interface PageviewRow {
  path: string
  /** ISO */
  enteredAt: string
  durationSec: number
  maxScrollPct: number
}

export interface EventRow {
  type: VisitorEventType
  path: string | null
  meta: Record<string, string | number | boolean | null> | null
  /** ISO */
  createdAt: string
}

/** Ориентиры (секции) одной страницы — для карты скролла */
export interface PendingLandmarks {
  path: string
  items: LandmarkRow[]
  /** ISO */
  updatedAt: string
}

export interface TabState {
  lastPing: number
  /** вкладка видима и пользователь взаимодействовал недавно */
  active: boolean
}

export interface CurrentPage {
  path: string
  enteredAt: number
  activeSec: number
  maxScroll: number
}

export interface VisitorRecord {
  id: string
  sessionId: string
  /** Порядковый номер визита этого посетителя (1 — первый) */
  visitNumber: number
  /** Когда посетитель появился впервые (ISO) */
  firstSeenAt: string

  ipAddress: string
  ipHash: string
  userAgent: string
  deviceType: VisitorDeviceType
  browser: string
  os: string
  country: string | null
  region: string | null
  city: string | null
  screenW: number | null
  screenH: number | null
  viewportW: number | null
  viewportH: number | null
  language: string | null
  timezone: string | null
  ymClientId: string | null

  /** Текущая страница (без query) */
  activePath: string
  landingPath: string
  exitPath: string

  referrerHost: string | null
  referrerType: ReferrerType
  channel: TrafficChannel
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  utmTerm: string | null
  utmContent: string | null
  yclid: string | null
  gclid: string | null

  /** ISO */
  startedAt: string
  /** ISO */
  lastActivity: string
  activeSeconds: number
  pagesCount: number
  eventsCount: number
  converted: boolean
  /** ID пользователя-сотрудника, которым оказался посетитель (заполняется при логине) */
  linkedUserId: number | null
  /** Отображаемое имя этого сотрудника (для пометки в истории) */
  linkedUserName: string | null

  tabs: Map<string, TabState>
  currentPage: CurrentPage | null
  pendingPageviews: PageviewRow[]
  pendingEvents: EventRow[]
  /**
   * UX-сигналы (копятся из POST /api/visitors/ux):
   * агрегированная сетка кликов, цели кликов, секции-ориентиры страниц,
   * ошибки клиента. Сбрасываются в БД общим flush'ем вместе с визитом.
   * Клики/цели привязаны к пути страницы (path в каждой строке).
   */
  pendingClicks: PendingClickRow[]
  pendingClickTargets: PendingClickTargetRow[]
  pendingLandmarks: PendingLandmarks[]
  pendingErrors: ClientErrorRow[]
  /**
   * Отпечатки ошибок клиента, уже учтённых в этом визите.
   * Нужны для дедупа МЕЖДУ flush'ами: pendingErrors очищается при каждом сбросе
   * в БД, а визит продолжается (иначе sessions/count завышаются).
   */
  seenErrorFingerprints: Set<string>
  dirty: boolean
}

/** Ячейка кликов с путём страницы (для агрегата site_click_daily) */
export interface PendingClickRow extends ClickBucketRow {
  path: string
}

/** Цель клика с путём страницы (для агрегата site_click_target_daily) */
export interface PendingClickTargetRow extends ClickTargetRow {
  path: string
}

/** То, что уходит в UI (без внутренних структур) */
export interface ActiveVisitor {
  id: string
  status: VisitorStatus
  activePath: string
  landingPath: string
  /** host реферера (имя поля сохранено для обратной совместимости) */
  referrer: string | null
  referrerType: ReferrerType
  channel: TrafficChannel
  channelLabel: string
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  startedAt: string
  lastActivity: string
  ipAddress: string
  userAgent: string
  deviceType: VisitorDeviceType
  browser: string
  os: string
  city: string | null
  visitNumber: number
  isReturning: boolean
  pagesCount: number
  eventsCount: number
  activeSeconds: number
  converted: boolean
}
