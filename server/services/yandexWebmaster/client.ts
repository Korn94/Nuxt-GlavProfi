// server/services/yandexWebmaster/client.ts
/**
 * 🔌 Клиент API Яндекс Вебмастера: «Расширенная выгрузка поисковых запросов по URL».
 * Документация: https://yandex.ru/dev/webmaster/doc/ru/reference/enhanced-export
 *
 *  GET  …/pro/serp/dates                      — даты, доступные для выгрузки
 *  POST …/pro/serp/queries/download/          — создать задачу (offline, 20 мин – 24 ч)
 *  GET  …/pro/serp/queries/download/{taskId}  — статус задачи и ссылка на файл
 *
 * ⚠️ Токен только на сервере (runtimeConfig.yandexWebmaster), в браузер не попадает.
 */

const API_BASE = 'https://api.webmaster.yandex.net'

export interface YandexWebmasterConfig {
  token: string
  userId: string
  hostId: string
  regionIds: number[]
}

export interface StartExportResponse {
  task_id: string
  free_quota_used?: number
  free_quota_remaining?: number
  pro_quota_remaining?: number
}

export interface ExportStatusResponse {
  download_status: 'IN_PROGRESS' | 'SUCCESS' | 'FAILED' | string
  url?: string
  error_code?: string
  error_message?: string
}

export class YandexApiError extends Error {
  status: number
  code: string
  body: any

  constructor(status: number, code: string, message: string, body?: any) {
    super(message)
    this.name = 'YandexApiError'
    this.status = status
    this.code = code
    this.body = body
  }
}

/** Конфиг из runtimeConfig; null — интеграция не настроена (нет токена/ID) */
export function getYandexConfig(): YandexWebmasterConfig | null {
  const raw = (useRuntimeConfig() as any).yandexWebmaster || {}
  const token = String(raw.token || '').trim()
  const userId = String(raw.userId || '').trim()
  const hostId = String(raw.hostId || '').trim()
  if (!token || !userId || !hostId) return null

  const regionIds = String(raw.regionIds || '')
    .split(',')
    .map(item => Number(item.trim()))
    .filter(id => Number.isInteger(id) && id > 0)

  return { token, userId, hostId, regionIds }
}

/** Человекочитаемое описание ошибки API для UI и логов */
export function describeYandexError(error: unknown): string {
  if (error instanceof YandexApiError) {
    switch (error.code) {
      case 'LIMITS_EXCEEDED':
        return 'Суточный лимит запросов Яндекса исчерпан (обновится в 00:00 МСК)'
      case 'SOME_DATES_ARE_UNAVAILABLE':
        return 'Яндекс ещё не отдаёт часть дат — повторите позже'
      case 'PAYLOAD_TOO_LARGE':
        return 'Слишком большой запрос (дат × страниц > 100)'
      case 'URLS_ARE_CORRUPTED':
        return 'Яндекс не принял адрес страницы'
      case 'WRONG_REGIONS':
        return 'Неверные идентификаторы регионов (YANDEX_WEBMASTER_REGION_IDS)'
      default:
        if (/parameter "user-id"/i.test(error.message)) {
          return 'YANDEX_WEBMASTER_USER_ID должен быть числом (поле user_id из GET /v4/user), а не Client ID/secret'
        }
        if (/parameter "host-id"/i.test(error.message)) {
          return 'YANDEX_WEBMASTER_HOST_ID указан неверно (ожидается вид https:glavprofi.ru:443)'
        }
        if (error.status === 401 || error.status === 403) {
          return 'Яндекс отклонил токен или доступ к сайту (проверьте YANDEX_WEBMASTER_TOKEN и права)'
        }
        return `Яндекс: ${error.message || error.code}`.slice(0, 300)
    }
  }
  return ((error as Error)?.message || 'Неизвестная ошибка').slice(0, 300)
}

async function request<T>(
  config: YandexWebmasterConfig,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown
): Promise<T> {
  const url = `${API_BASE}/v4/user/${config.userId}/hosts/${config.hostId}${path}`

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `OAuth ${config.token}`,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  })

  const text = await response.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  if (!response.ok) {
    throw new YandexApiError(
      response.status,
      String(json?.code || json?.error_code || `HTTP_${response.status}`),
      String(json?.message || json?.error_message || text.slice(0, 200) || response.statusText),
      json
    )
  }

  return json as T
}

/** Даты, по которым Яндекс уже готов отдавать данные ('YYYY-MM-DD') */
export async function fetchAvailableDates(config: YandexWebmasterConfig): Promise<string[]> {
  const res = await request<{ dates?: string[] }>(config, 'GET', '/pro/serp/dates')
  return (res?.dates || []).map(date => String(date).slice(0, 10))
}

/** Создать задачу выгрузки: одна страница × набор дат (расходует dates.length запросов) */
export async function startExport(
  config: YandexWebmasterConfig,
  path: string,
  dates: string[]
): Promise<StartExportResponse> {
  return request<StartExportResponse>(config, 'POST', '/pro/serp/queries/download/', {
    dates,
    paths: [path],
    region_ids: config.regionIds,
    // По документации — строка 'true' | 'false'. Базовый доступ = 100 запросов в сутки.
    use_pro_tariff: 'false',
  })
}

export async function fetchExportStatus(
  config: YandexWebmasterConfig,
  taskId: string
): Promise<ExportStatusResponse> {
  return request<ExportStatusResponse>(
    config,
    'GET',
    `/pro/serp/queries/download/${encodeURIComponent(taskId)}`
  )
}

/**
 * Скачать готовый файл отчёта. Ссылка (storage.mds.yandex.net) обычно подписана,
 * поэтому сначала без токена; при 401/403 повторяем с OAuth-заголовком.
 */
export async function downloadReport(config: YandexWebmasterConfig, url: string): Promise<Buffer> {
  let response = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (response.status === 401 || response.status === 403) {
    response = await fetch(url, {
      headers: { Authorization: `OAuth ${config.token}` },
      signal: AbortSignal.timeout(120_000),
    })
  }
  if (!response.ok) {
    throw new Error(`Не удалось скачать отчёт: HTTP ${response.status}`)
  }
  return Buffer.from(await response.arrayBuffer())
}
