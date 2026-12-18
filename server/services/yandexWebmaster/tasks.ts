// server/services/yandexWebmaster/tasks.ts
/**
 * 🚚 Жизненный цикл выгрузок: постановка задачи в Яндекс → опрос статуса →
 * скачивание и сохранение строк в БД.
 *
 * Лимит Яндекса: 1 страница × 1 день = 1 запрос, 100 в сутки (сброс 00:00 МСК).
 * Выгрузка офлайн (20 минут – 24 часа), поэтому результат подтягивает cron
 * (server/plugins/analytics-yandex.ts) или кнопка «Проверить выгрузки».
 */
import { eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { analyticsYaPageDays, analyticsYaQueries, analyticsYaTasks } from '../../db/schema'
import {
  describeYandexError,
  downloadReport,
  fetchExportStatus,
  getYandexConfig,
  startExport,
  type YandexWebmasterConfig,
} from './client'
import { getAvailableDates, getQuota, loadCoverage, missingDates } from './coverage'
import { WINDOW_DAYS, mskDate, mskDateTime, parseMskDateTime } from './dates'
import { listPublicPaths } from './pages'
import { parseExport } from './parser'
import { SETTING_QUOTA_REMAINING, setSetting } from './settings'

/** Выгрузка, которая висит дольше этого срока, считается потерянной (Яндекс: «до 24 часов») */
const TASK_TIMEOUT_MS = 36 * 60 * 60 * 1000
const INSERT_BATCH = 500

/** Защита от двойного клика/параллельных запусков по одной странице */
const startingPaths = new Set<string>()
let processing = false

export class AnalyticsError extends Error {
  statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export interface StartResult {
  path: string
  taskId: string
  days: number
  from: string
  to: string
  /** Запрошено меньше, чем не хватает, — не хватило суточной квоты */
  limitedByQuota: boolean
}

// ── Постановка выгрузки ───────────────────────────────────────────────

/** Запросить у Яндекса все недостающие дни страницы (максимум — остаток квоты) */
export async function startPageExport(
  path: string,
  source: 'manual' | 'auto' = 'manual',
  config: YandexWebmasterConfig | null = getYandexConfig()
): Promise<StartResult> {
  if (!config) {
    throw new AnalyticsError(400, 'Интеграция с Яндекс Вебмастером не настроена (нет токена/ID в .env)')
  }

  if (startingPaths.has(path)) throw new AnalyticsError(409, 'Выгрузка этой страницы уже запускается')
  startingPaths.add(path)

  try {
    const paths = await listPublicPaths()
    if (!paths.includes(path)) throw new AnalyticsError(404, 'Страница не найдена в sitemap.xml')

    const available = await getAvailableDates(config)
    const coverage = (await loadCoverage(path)).get(path)
    const missing = missingDates(coverage, available)
    if (!missing.length) {
      throw new AnalyticsError(409, 'Нет новых дней для выгрузки (всё загружено или уже запрошено)')
    }

    const quota = await getQuota()
    if (quota.remaining <= 0) {
      throw new AnalyticsError(429, 'Суточный лимит Яндекса (100 запросов) исчерпан — обновится в 00:00 МСК')
    }

    // При нехватке квоты берём самые свежие дни — они ценнее старых
    const dates = missing.slice(-Math.min(quota.remaining, WINDOW_DAYS))

    let response
    try {
      response = await startExport(config, path, dates)
    } catch (error) {
      throw new AnalyticsError(502, describeYandexError(error))
    }

    await db.insert(analyticsYaTasks).values({
      taskId: response.task_id,
      path,
      dates: JSON.stringify(dates),
      daysCount: dates.length,
      status: 'in_progress',
      source,
      createdAt: mskDateTime(),
    })

    if (typeof response.free_quota_remaining === 'number') {
      await setSetting(SETTING_QUOTA_REMAINING, `${mskDate()}|${response.free_quota_remaining}`)
    }

    console.log(
      `[AnalyticsYandex] ▶️ Выгрузка ${path}: ${dates.length} дн. (${dates[0]} … ${dates[dates.length - 1]}), задача ${response.task_id}, источник: ${source}`
    )

    return {
      path,
      taskId: response.task_id,
      days: dates.length,
      from: dates[0]!,
      to: dates[dates.length - 1]!,
      limitedByQuota: dates.length < missing.length,
    }
  } finally {
    startingPaths.delete(path)
  }
}

// ── Сохранение результата ─────────────────────────────────────────────

async function saveRows(task: typeof analyticsYaTasks.$inferSelect, buffer: Buffer): Promise<number> {
  const dates = new Set<string>(JSON.parse(task.dates) as string[])
  const parsed = parseExport(buffer)

  // Строка без даты допустима только для выгрузки за один день
  const onlyDate = dates.size === 1 ? [...dates][0]! : null
  const values: Array<typeof analyticsYaQueries.$inferInsert> = []
  for (const row of parsed) {
    const date = row.date ?? onlyDate
    if (!date || !dates.has(date)) continue
    values.push({
      path: task.path,
      date,
      query: row.query.slice(0, 255),
      region: row.region.slice(0, 64),
      clicks: row.clicks,
      impressions: row.impressions,
      position: row.position.toFixed(2),
    })
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < values.length; i += INSERT_BATCH) {
      await tx
        .insert(analyticsYaQueries)
        .values(values.slice(i, i + INSERT_BATCH))
        .onDuplicateKeyUpdate({
          set: {
            clicks: sql`VALUES(\`clicks\`)`,
            impressions: sql`VALUES(\`impressions\`)`,
            position: sql`VALUES(\`position\`)`,
          },
        })
    }

    // Отмечаем дни покрытыми даже при нуле строк: «запросов нет» — тоже результат,
    // иначе кнопка снова просила бы эти дни и тратила квоту.
    const dayRows = [...dates].map(date => ({ path: task.path, date }))
    await tx
      .insert(analyticsYaPageDays)
      .values(dayRows)
      .onDuplicateKeyUpdate({ set: { date: sql`VALUES(\`date\`)` } })
  })

  return values.length
}

async function failTask(id: number, message: string): Promise<void> {
  await db
    .update(analyticsYaTasks)
    .set({ status: 'failed', error: message.slice(0, 500), finishedAt: mskDateTime() })
    .where(eq(analyticsYaTasks.id, id))
}

// ── Опрос статуса ─────────────────────────────────────────────────────

export interface ProcessResult {
  checked: number
  completed: number
  failed: number
  stillRunning: number
}

/** Проверить все выгрузки «в процессе»: готовые — скачать и сохранить */
export async function processPendingTasks(
  config: YandexWebmasterConfig | null = getYandexConfig()
): Promise<ProcessResult> {
  const result: ProcessResult = { checked: 0, completed: 0, failed: 0, stillRunning: 0 }
  if (!config || processing) return result

  processing = true
  try {
    const tasks = await db
      .select()
      .from(analyticsYaTasks)
      .where(eq(analyticsYaTasks.status, 'in_progress'))
      .orderBy(analyticsYaTasks.createdAt)

    for (const task of tasks) {
      result.checked++

      try {
        const status = await fetchExportStatus(config, task.taskId)

        if (status.download_status === 'SUCCESS' && status.url) {
          const rows = await saveRows(task, await downloadReport(config, status.url))
          await db
            .update(analyticsYaTasks)
            .set({ status: 'success', rowsCount: rows, error: null, finishedAt: mskDateTime() })
            .where(eq(analyticsYaTasks.id, task.id))
          result.completed++
          console.log(`[AnalyticsYandex] ✅ ${task.path}: сохранено строк ${rows} (задача ${task.taskId})`)
        } else if (status.download_status === 'FAILED') {
          await failTask(task.id, status.error_message || status.error_code || 'Яндекс не смог сформировать выгрузку')
          result.failed++
          console.error(`[AnalyticsYandex] ❌ ${task.path}: ${status.error_code} ${status.error_message}`)
        } else if (Date.now() - parseMskDateTime(task.createdAt) > TASK_TIMEOUT_MS) {
          await failTask(task.id, 'Выгрузка не завершилась за 36 часов')
          result.failed++
        } else {
          result.stillRunning++
        }
      } catch (error) {
        // Сетевая ошибка/временный сбой Яндекса — задачу не трогаем, проверим в следующий раз.
        // Файл, который не удалось разобрать, повторно не скачиваем — это не лечится ретраем.
        const message = describeYandexError(error)
        if ((error as Error)?.name === 'ExportParseError') {
          await failTask(task.id, message)
          result.failed++
        } else {
          result.stillRunning++
        }
        console.error(`[AnalyticsYandex] ⚠️ Проверка задачи ${task.taskId} (${task.path}):`, message)
      }
    }
  } finally {
    processing = false
  }

  return result
}

