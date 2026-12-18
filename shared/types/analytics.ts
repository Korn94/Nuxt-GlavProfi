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
