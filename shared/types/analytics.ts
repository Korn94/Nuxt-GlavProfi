// shared/types/analytics.ts
/**
 * 📊 Типы раздела «Аналитика» (/cabinet/analytics): выгрузка поисковых запросов
 * из Яндекс Вебмастера (расширенная выгрузка по URL).
 * Используются и сервером (server/api/analytics, server/services/yandexWebmaster),
 * и клиентом (app/components/pages/Cabinet/Analytics).
 */

/** Квота API Яндекса: 1 единица = 1 страница × 1 день */
export interface AnalyticsQuota {
  limit: number
  used: number
  remaining: number
}

/** Строка списка публичных страниц */
export interface AnalyticsPageRow {
  /** Путь страницы с ведущим слэшем: /prices/ofisy */
  path: string
  /** Сколько дней уже сохранено */
  coveredDays: number
  /** Первый / последний сохранённый день (YYYY-MM-DD) */
  firstDate: string | null
  lastDate: string | null
  /** Сколько дней можно догрузить (в пределах 90 дней, без уже запрошенных) */
  missingDays: number
  /** Дни в уже запущенной выгрузке (ждём ответ Яндекса) */
  pendingDays: number
  /** Есть ли строки с запросами (можно открыть аналитику страницы) */
  hasData: boolean
  totalClicks: number
  totalImpressions: number
  /** Ошибка последней выгрузки страницы (если она последняя и неуспешная) */
  lastError: string | null
}

export interface AnalyticsPagesResponse {
  /** Заданы ли токен/user/host в окружении */
  configured: boolean
  /** Окно истории, дней (90) */
  windowDays: number
  /** Сколько дней из окна сейчас доступно для выгрузки в Яндексе (данные приходят с задержкой) */
  availableDays: number
  quota: AnalyticsQuota
  auto: {
    enabled: boolean
    /** Пояснение сборщика («Автосбор завершён…», ошибка и т.п.) */
    message: string
  }
  /** Количество выгрузок в ожидании ответа Яндекса */
  activeTasks: number
  /** Последняя доступная для выгрузки дата в Яндексе */
  latestAvailableDate: string | null
  pages: AnalyticsPageRow[]
  /** Ошибка получения данных из Яндекса (не блокирует список) */
  apiError: string | null
}

export interface AnalyticsDailyPoint {
  day: string
  clicks: number
  impressions: number
  /** Средняя позиция, взвешенная по показам */
  position: number
}

export interface AnalyticsQueryRow {
  query: string
  clicks: number
  impressions: number
  ctr: number
  position: number
  /** Сколько дней запрос встречался */
  days: number
}

export interface AnalyticsRegionRow {
  region: string
  label: string
  clicks: number
  impressions: number
}

export interface AnalyticsPageDetailsResponse {
  path: string
  firstDate: string | null
  lastDate: string | null
  totals: { clicks: number; impressions: number; ctr: number; position: number; queries: number }
  daily: AnalyticsDailyPoint[]
  queries: AnalyticsQueryRow[]
  regions: AnalyticsRegionRow[]
}

// ============================================
// 🔗 СКВОЗНАЯ АНАЛИТИКА: поиск Яндекса × поведение на сайте
// ============================================
// Связка двух разделов по общему ключу «путь страницы + день»:
//  - analytics_ya_queries (показы/клики/позиция из Яндекс.Вебмастера);
//  - site_visitor_* (визиты, просмотры, обращения — из /cabinet/online).

/** Строка таблицы «SEO + поведение»: одна страница × Яндекс × онлайн */
export interface AnalyticsOverviewRow {
  path: string
  /** Есть данные Яндекса за период (страница выгружалась) */
  hasYandex: boolean
  /** Показы в поиске */
  impressions: number
  /** Клики из поиска */
  clicks: number
  /** CTR, % (клики / показы) */
  ctr: number
  /** Средняя позиция (взвешена по показам) */
  position: number
  /** Число уникальных поисковых запросов */
  queries: number
  /** Сколько дней периода покрыто данными Яндекса */
  coveredDays: number

  /** Есть данные онлайна за период */
  hasSite: boolean
  /** Просмотры страницы (pageviews) */
  views: number
  /** Уникальные посетители страницы */
  visitors: number
  /** Визиты, начавшиеся (landing) на этой странице */
  landingVisits: number
  /** Визиты с входом на страницу из органики Яндекса (channel = organic_yandex) */
  organicVisits: number
  /** Доля кликов Яндекса, дошедших до сайта: organicVisits / clicks, % */
  organicCaptureRate: number
  /** Среднее активное время на странице, сек */
  avgSeconds: number
  /** Средняя глубина скролла, % */
  avgScroll: number
  /** Выходы со страницы (визиты, закончившиеся здесь) */
  exits: number
  /** Доля выходов от просмотров, % */
  exitRate: number
  /** Визиты с обращением (звонок/мессенджер/email/заявка) */
  conversions: number
  /** Конверсия визитов, начавшихся на странице, % */
  conversionRate: number
  /** Отказы среди визитов, начавшихся на странице, % */
  bounceRate: number
}

/** Сводные показатели сквозной таблицы (за период) */
export interface AnalyticsOverviewTotals {
  impressions: number
  clicks: number
  ctr: number
  position: number
  queries: number
  views: number
  visitors: number
  landingVisits: number
  organicVisits: number
  organicCaptureRate: number
  avgSeconds: number
  avgScroll: number
  conversions: number
  conversionRate: number
  bounceRate: number
}

/** Точка дневного сравнения «Яндекс ↔ сайт» */
export interface AnalyticsDailyComparePoint {
  day: string
  yandexClicks: number
  yandexImpressions: number
  yandexPosition: number
  /** Просмотры страниц сайта за день */
  views: number
  /** Визиты (сессии) за день */
  visits: number
  /** Визиты из органики Яндекса */
  organicVisits: number
  /** Визиты с обращением */
  conversions: number
}

/** Ответ GET /api/search-analytics/overview?days=30&path=… */
export interface AnalyticsOverviewResponse {
  days: number
  /** Окно истории Яндекса, дней (90) */
  windowDays: number
  /** Последний доступный день Яндекса (для подписи) */
  lastYandexDate: string | null
  /** Фильтр по одной странице (если передан path) */
  path: string | null
  rows: AnalyticsOverviewRow[]
  totals: AnalyticsOverviewTotals
  daily: AnalyticsDailyComparePoint[]
}

/** Топ-страница по запросу (для колонки «Где показывается») */
export interface AnalyticsQueryTopPage {
  path: string
  clicks: number
  impressions: number
  position: number
}

/** Строка сквозной таблицы запросов (по всему сайту) */
export interface AnalyticsQueryAggregateRow {
  query: string
  clicks: number
  impressions: number
  ctr: number
  position: number
  /** Сколько дней периода запрос встречался */
  days: number
  /** Число страниц, по которым запрос показывался */
  pages: number
  /** Каннибализация: один запрос ведёт на несколько страниц */
  cannibalized: boolean
  topPages: AnalyticsQueryTopPage[]
}

/** Ответ GET /api/search-analytics/queries?days=30 */
export interface AnalyticsQueriesResponse {
  days: number
  windowDays: number
  lastYandexDate: string | null
  rows: AnalyticsQueryAggregateRow[]
  totals: {
    queries: number
    clicks: number
    impressions: number
    ctr: number
    position: number
    /** Сколько запросов ведут на несколько страниц (среди показанных) */
    cannibalized: number
  }
}

/** Вид «возможности» из сквозной аналитики */
export type AnalyticsOpportunityKind =
  | 'low_ctr'          // много показов при низком CTR (запрос)
  | 'cannibalization'  // один запрос ведёт на несколько страниц
  | 'weak_behavior'    // клики есть, но поведение на странице слабое
  | 'no_conversion'    // есть органика, но нет обращений
  | 'traffic_drop'     // просадка кликов (неделя к неделе)

/** Строка «возможности» — что можно улучшить */
export interface AnalyticsOpportunity {
  kind: AnalyticsOpportunityKind
  /** Вес проблемы для сортировки (чем больше, тем важнее) */
  score: number
  /** Страница (если проблема по странице) */
  path: string | null
  /** Поисковый запрос (если проблема по запросу) */
  query: string | null
  impressions: number
  clicks: number
  ctr: number
  position: number
  /** Число страниц с запросом (для каннибализации) */
  pages: number
  /** Ожидаемый CTR по позиции, % (для low_ctr) */
  expectedCtr: number
  /** Клики за предыдущий период (для traffic_drop) */
  prevClicks: number
  /** Показы за предыдущий период (для traffic_drop) */
  prevImpressions: number
  /** Онлайн-метрики страницы (если есть) */
  visits: number
  organicVisits: number
  conversions: number
  conversionRate: number
  bounceRate: number
  avgScroll: number
}

/** Ответ GET /api/search-analytics/opportunities?days=30 */
export interface AnalyticsOpportunitiesResponse {
  days: number
  windowDays: number
  lastYandexDate: string | null
  rows: AnalyticsOpportunity[]
  /** Пороги, ниже которых «возможности» не ищем (анти-шум) */
  thresholds: {
    minImpressions: number
    minClicks: number
    minOrganicVisits: number
  }
}
