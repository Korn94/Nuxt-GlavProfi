// server/services/yandexWebmaster/auto.ts
/**
 * 🤖 Автосбор статистики. Запускается cron-плагином server/plugins/analytics-yandex.ts,
 * включается/выключается кнопкой на странице «Аналитика» (настройка в БД).
 *
 * Логика «умного» режима (чтобы не тратить квоту впустую):
 *  - страница без данных — собираем сразу, сколько позволяет остаток квоты;
 *  - страница с данными — обновляем, только когда накопилось AUTO_REFRESH_MIN_DAYS
 *    новых дней (ежедневный запрос одного дня по каждой странице бессмысленен);
 *  - сломанную страницу повторяем не чаще раза в 6 часов;
 *  - страницу целиком не дробим: не влезла в остаток — ждём следующих суток.
 */
import { describeYandexError, getYandexConfig } from './client'
import { getAvailableDates, getQuota, loadCoverage, missingDates } from './coverage'
import { mskDateTime } from './dates'
import { listPublicPaths } from './pages'
import { SETTING_AUTO_MESSAGE, isAutoEnabled, setSetting } from './settings'
import { AnalyticsError, startPageExport } from './tasks'

/** Автосбор обновляет страницу с уже имеющимися данными, только когда накопилось N дней */
export const AUTO_REFRESH_MIN_DAYS = 7
/** Не повторять автосбор по странице, у которой последняя выгрузка упала недавно */
const AUTO_RETRY_AFTER_FAIL_MS = 6 * 60 * 60 * 1000
/** Максимум постановок за один тик */
const AUTO_MAX_STARTS_PER_TICK = 20

export async function runAutoCollect(): Promise<{ started: number; message: string }> {
  const config = getYandexConfig()
  if (!config) return { started: 0, message: 'Интеграция не настроена' }
  if (!(await isAutoEnabled())) return { started: 0, message: 'Автосбор выключен' }

  let message = ''
  let started = 0

  try {
    const [paths, available] = await Promise.all([listPublicPaths(), getAvailableDates(config)])
    const coverage = await loadCoverage()
    const now = Date.now()

    const candidates = paths
      .map((path) => {
        const item = coverage.get(path)
        return { path, item, missing: missingDates(item, available).length }
      })
      .filter(({ item, missing }) => {
        if (!missing) return false
        if (item?.pending.size) return false
        if (item?.lastFailedAt && now - item.lastFailedAt < AUTO_RETRY_AFTER_FAIL_MS) return false
        const hasData = (item?.covered.size ?? 0) > 0
        return !hasData || missing >= AUTO_REFRESH_MIN_DAYS
      })
      // Сначала страницы, по которым больше всего пропусков
      .sort((a, b) => b.missing - a.missing)

    if (!candidates.length) {
      message = `Всё собрано (${mskDateTime()} МСК)`
    } else {
      let remaining = (await getQuota()).remaining

      for (const candidate of candidates) {
        if (started >= AUTO_MAX_STARTS_PER_TICK) break
        if (candidate.missing > remaining) continue

        try {
          const res = await startPageExport(candidate.path, 'auto', config)
          started++
          remaining -= res.days
        } catch (error) {
          if (error instanceof AnalyticsError && error.statusCode === 429) break
          console.error(`[AnalyticsYandex] ⚠️ Автосбор ${candidate.path}:`, (error as Error).message)
        }
      }

      message = started
        ? `Автосбор: запущено выгрузок ${started} (${mskDateTime()} МСК)`
        : `Автосбор ждёт лимита: осталось ${remaining} из 100 запросов (${mskDateTime()} МСК)`
    }
  } catch (error) {
    message = `Автосбор: ${describeYandexError(error)}`
    console.error('[AnalyticsYandex] ❌ Автосбор:', error)
  }

  await setSetting(SETTING_AUTO_MESSAGE, message)
  return { started, message }
}
