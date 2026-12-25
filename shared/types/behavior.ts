// shared/types/behavior.ts
/**
 * 📈 Типы раздела «Поведение» (/cabinet/analytics → вкладка «Поведение», только admin).
 *
 * Данные собирает собственный трекер посетителей (app/composables/useVisitorTracker.ts):
 * - клики (агрегированная сетка 5% + подписи интерактивных элементов);
 * - карта скролла (кривая достижения + привязка к секциям-ориентирам);
 * - пути пользователей (переходы между страницами внутри визита);
 * - поля форм (фокус/ошибки валидации/поле отвала — без значений ввода);
 * - rage/dead clicks и ошибки клиента (window.onerror/unhandledrejection).
 *
 * API: /api/search-analytics/behavior/overview | flow | page
 *      (префикс /api/search-analytics закрыт ролью admin).
 */

// ============================================
// ОБЗОР ПОВЕДЕНИЯ ЗА ПЕРИОД
// ============================================

/** Сводные показатели вовлечённости и качества за период */
export interface BehaviorTotals {
  visits: number
  visitors: number
  /** Вовлечённые визиты: активное время ≥ 15 с, ≥ 2 страниц или обращение */
  engagedVisits: number
  /** Доля вовлечённых визитов, % */
  engagedRate: number
  avgSeconds: number
  avgPages: number
  conversions: number
  conversionRate: number
  bounceRate: number
  pageviews: number
  /** Доля просмотров страниц, доскролливших до 50% / 75% / 100%, % */
  scroll50Rate: number
  scroll75Rate: number
  scroll100Rate: number
  /** Визиты с любым событием-действием (CTA, форма, телефон, мессенджер…) */
  interactionVisits: number
  interactionRate: number
  /** Диагностика UX (не действия пользователя) */
  rageClicks: number
  deadClicks: number
  /** Ошибки клиента: всего срабатываний и уникальных отпечатков */
  errorsCount: number
  errorsUnique: number
}

/** Точка дневной динамики вовлечённости */
export interface BehaviorDailyPoint {
  day: string
  visits: number
  engagedVisits: number
  conversions: number
  pageviews: number
  rageClicks: number
  deadClicks: number
}

/** Вовлечённость по каналам трафика */
export interface BehaviorChannelRow {
  channel: string
  channelLabel: string
  visits: number
  engagedRate: number
  avgSeconds: number
  bounceRate: number
  conversionRate: number
}

/** Поведение по странице (топ страниц за период) */
export interface BehaviorPageRow {
  path: string
  views: number
  visitors: number
  avgSeconds: number
  avgScroll: number
  /** % просмотров с достижением 50% / 75% скролла */
  scroll50Rate: number
  scroll75Rate: number
  exits: number
  exitRate: number
  rageClicks: number
  deadClicks: number
  errors: number
}

/** Топ целей проблемных кликов (rage/dead) */
export interface BehaviorUxTargetRow {
  type: 'rage_click' | 'dead_click'
  target: string
  total: number
}

/** Сгруппированная ошибка клиента (fingerprint) */
export interface BehaviorErrorRow {
  fingerprint: string
  message: string
  source: string | null
  count: number
  sessions: number
  paths: string[]
  browsers: string[]
  firstSeenAt: string | null
  lastSeenAt: string | null
  /** Последний визит, где встретилась ошибка (для перехода в карточку визита) */
  lastSessionId: string | null
  lastVisitorId: string | null
}

/** Ответ GET /api/search-analytics/behavior/overview?days=30 */
export interface BehaviorOverviewResponse {
  days: number
  totals: BehaviorTotals
  daily: BehaviorDailyPoint[]
  channels: BehaviorChannelRow[]
  pages: BehaviorPageRow[]
  uxTargets: BehaviorUxTargetRow[]
  errors: BehaviorErrorRow[]
  /** Всего срабатываний ошибок за период (ошибки обрезаны лимитом) */
  errorsTotal: number
}

// ============================================
// ПУТИ ПОЛЬЗОВАТЕЛЕЙ (USER FLOW)
// ============================================

/** Узел Sankey-диаграммы путей */
export interface BehaviorFlowNode {
  id: string
  label: string
  views: number
  landingVisits: number
  exits: number
  conversions: number
}

/** Связь Sankey: сколько визитов перешло со страницы from на страницу to */
export interface BehaviorFlowLink {
  from: string
  to: string
  sessions: number
  conversions: number
}

/** Строка таблицы «Топ переходов» */
export interface BehaviorTransitionRow {
  from: string
  to: string
  sessions: number
  /** Доля переходов от всех переходов с этой страницы, % */
  share: number
  conversions: number
}

/** Частый маршрут визита (вход → … → выход), до 4 шагов */
export interface BehaviorJourneyRow {
  steps: string[]
  sessions: number
  conversions: number
}

/** Ответ GET /api/search-analytics/behavior/flow?days=30 */
export interface BehaviorFlowResponse {
  days: number
  nodes: BehaviorFlowNode[]
  links: BehaviorFlowLink[]
  transitions: BehaviorTransitionRow[]
  journeys: BehaviorJourneyRow[]
  /** Визиты с двумя и более просмотрами — база для анализа путей */
  sessionsWithPath: number
  /**
   * Сколько связей не попало на Sankey-схему: обратные переходы, замыкающие цикл
   * (Sankey — только DAG). Полные переходы — в transitions.
   */
  droppedLinks: number
  /** Визитов в отброшенных связях */
  droppedSessions: number
}

// ============================================
// ПОВЕДЕНИЕ ОДНОЙ СТРАНИЦЫ
// ============================================

/** Ячейка тепловой карты кликов: x/y — % от документа (кратно 5) */
export interface BehaviorClickCell {
  x: number
  y: number
  clicks: number
}

/** Топ кликабельных элементов страницы */
export interface BehaviorClickTarget {
  label: string
  clicks: number
}

/** Секция-ориентир на странице (для карты скролла) */
export interface BehaviorLandmark {
  id: string
  label: string
  /** Позиция верха секции в % от прокручиваемой высоты (сравнимо с maxScrollPct) */
  top: number
  /**
   * Та же позиция в % от полной высоты документа (шкала тепловой карты кликов).
   * Нужна, чтобы ориентиры не «съезжали» относительно сетки кликов на длинных
   * страницах (клики считаются от scrollHeight, скролл — от scrollHeight − viewport).
   */
  docTop?: number
}

/** Точка кривой достижения скролла (накопленно: доля просмотров, дошедших до pct) */
export interface BehaviorScrollReachPoint {
  pct: number
  share: number
}

/** Ориентир + доля просмотров, доскролливших до него */
export interface BehaviorLandmarkReach extends BehaviorLandmark {
  reachPct: number
  reachedViews: number
}

/** Статистика поля формы на странице */
export interface BehaviorFormFieldRow {
  source: string
  field: string
  focuses: number
  errors: number
}

/** Поле, на котором чаще всего бросают форму (сессия с фокусом, но без отправки) */
export interface BehaviorFormDropoffRow {
  source: string
  field: string
  sessions: number
}

/** Проблемные клики на странице */
export interface BehaviorPageUxRow {
  type: 'rage_click' | 'dead_click'
  target: string
  total: number
}

/** Ошибки клиента на странице */
export interface BehaviorPageErrorRow {
  fingerprint: string
  message: string
  source: string | null
  count: number
  sessions: number
  lastSeenAt: string | null
  lastSessionId: string | null
  lastVisitorId: string | null
}

/** Ответ GET /api/search-analytics/behavior/page?path=/…&days=30&device=desktop */
export interface BehaviorPageResponse {
  path: string
  days: number
  device: string
  views: number
  clickMap: BehaviorClickCell[]
  clickTargets: BehaviorClickTarget[]
  landmarks: BehaviorLandmark[]
  scrollReach: BehaviorScrollReachPoint[]
  landmarkReach: BehaviorLandmarkReach[]
  ux: BehaviorPageUxRow[]
  errors: BehaviorPageErrorRow[]
  formFields: BehaviorFormFieldRow[]
  formDropoff: BehaviorFormDropoffRow[]
}
