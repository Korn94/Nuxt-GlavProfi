// app/utils/appUpdate.ts
/**
 * 🏷️ Чистые помощники проверки обновления сайта (без DOM и сети) — под unit-тесты.
 * Используются в app/plugins/app-update.client.ts.
 */

/** Ключ sessionStorage: когда последний раз перезагружались из-за ошибки чанка. */
export const CHUNK_RELOAD_GUARD_KEY = 'app-update:last-chunk-reload'

/** Минимальный интервал между перезагрузками из-за ошибки чанка (анти-цикл). */
export const CHUNK_RELOAD_COOLDOWN_MS = 60_000

/**
 * Отличается ли версия на сервере от версии, запечённой в эту вкладку.
 *
 * Пустые значения и 'unknown' (сервер не смог отдать метку) — НЕ повод звать
 * на перезагрузку: лучше промолчать, чем показывать ложное уведомление.
 */
export function isVersionChanged(
  clientVersion: string | null | undefined,
  serverVersion: string | null | undefined
): boolean {
  const client = String(clientVersion ?? '').trim()
  const server = String(serverVersion ?? '').trim()
  if (!client || !server || server === 'unknown') return false
  return client !== server
}

/**
 * Пора ли снова спрашивать /api/version (троттлинг).
 *
 * Триггеры (visibilitychange, online, переподключение сокета) могут сработать
 * пачкой — не долбим сервер запросами чаще, чем раз в minGapMs.
 */
export function shouldCheckNow(lastCheckAt: number, now: number, minGapMs: number): boolean {
  if (!Number.isFinite(lastCheckAt) || lastCheckAt <= 0) return true
  if (!Number.isFinite(now)) return false
  return now - lastCheckAt >= minGapMs
}

/**
 * Похоже ли ошибка на «не удалось загрузить чанк» (устаревший билд после
 * деплоя: старый HTML/SPA ссылается на уже удалённый `_nuxt/*.js`).
 *
 * Тексты — из Vite, webpack и браузеров (Chrome / Firefox / Safari).
 */
const CHUNK_LOAD_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading (CSS )?chunk [\w-]+ failed|ChunkLoadError/i

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false
  const message = typeof error === 'string'
    ? error
    : (error as { message?: unknown })?.message
  return typeof message === 'string' && CHUNK_LOAD_ERROR_RE.test(message)
}

/**
 * Можно ли перезагрузить страницу из-за ошибки чанка (анти-цикл).
 *
 * Если в этой вкладке уже перезагружались меньше cooldownMs назад — нельзя:
 * значит сборка реально битая и перезагрузка не поможет (будет цикл).
 * При первом срабатывании метка времени записывается в storage; после успешной
 * загрузки приложения (`app:mounted`) её снимает плагин.
 *
 * @param storage sessionStorage-совместимый объект (в тестах — заглушка)
 */
export function canReloadOnChunkError(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  now: number,
  cooldownMs: number = CHUNK_RELOAD_COOLDOWN_MS,
  key: string = CHUNK_RELOAD_GUARD_KEY
): boolean {
  if (!storage) return false

  let last = 0
  try {
    last = Number(storage.getItem(key) || 0)
  } catch {
    return false
  }

  if (Number.isFinite(last) && last > 0 && now - last < cooldownMs) return false

  try {
    storage.setItem(key, String(now))
  } catch {
    // Приватный режим/переполнение — не блокируем восстановление
  }

  return true
}
