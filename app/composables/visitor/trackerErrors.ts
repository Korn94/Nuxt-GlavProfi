// app/composables/visitor/trackerErrors.ts
/**
 * Запись ошибок клиента: window 'error' и 'unhandledrejection'.
 *
 * Зачем: серверные логи (server/plugins/error-handler.ts) не видят JS-ошибок
 * в браузере пользователя. Здесь — только публичные страницы (трекер работает
 * лишь для анонимов), лимит 10 ошибок на сессию, дедуп по ключу, фильтр шума
 * (расширения, обрывы чанков, ResizeObserver). Текст ошибки чистится на сервере
 * (query-строки вырезаются, fingerprint считается там же).
 */

import { queueClientError } from './uxQueue'
import { isIgnoredClientError } from './uxDetect'

/** Максимум ошибок, отправляемых за сессию */
const MAX_ERRORS_PER_SESSION = 10

/**
 * Запустить перехват ошибок клиента.
 * @param getPath возвращает путь текущей страницы
 * @returns функция остановки
 */
export function startErrorTracking(getPath: () => string): () => void {
  if (typeof window === 'undefined') return () => {}

  const seen = new Set<string>()

  function push(message: string, source: string, line?: number, col?: number, stack?: string): void {
    if (seen.size >= MAX_ERRORS_PER_SESSION) return
    if (isIgnoredClientError(message, source)) return

    // Чужие домены (Метрика, GA, CDN-виджеты) не наши ошибки
    if (source && /^https?:\/\//i.test(source)) {
      try {
        if (new URL(source).origin !== window.location.origin) return
      } catch {
        // некорректный URL — пропускаем как есть
      }
    }

    const key = `${message.slice(0, 120)}|${source}|${line ?? ''}|${col ?? ''}`
    if (seen.has(key)) return
    seen.add(key)

    queueClientError(getPath(), {
      message: message.slice(0, 300),
      source: source || undefined,
      line: typeof line === 'number' && Number.isFinite(line) ? line : undefined,
      col: typeof col === 'number' && Number.isFinite(col) ? col : undefined,
      stack: stack ? stack.slice(0, 800) : undefined
    })
  }

  const onError = (event: ErrorEvent): void => {
    const source = event.filename || ''
    const err = event.error as Error | undefined
    const message = event.message || err?.message || ''
    // Ресурсные ошибки (img/script) приходят без message — пропускаем
    if (!message) return
    push(message, source, event.lineno, event.colno, err?.stack)
  }

  const onRejection = (event: PromiseRejectionEvent): void => {
    const reason = event.reason as unknown
    let message = ''
    let stack: string | undefined
    if (reason instanceof Error) {
      message = reason.message || String(reason)
      stack = reason.stack
    } else if (typeof reason === 'string') {
      message = reason
    } else {
      try {
        message = JSON.stringify(reason)
      } catch {
        message = 'Unhandled rejection'
      }
    }
    if (!message) return
    push(message, '', undefined, undefined, stack)
  }

  window.addEventListener('error', onError, true)
  window.addEventListener('unhandledrejection', onRejection)

  return () => {
    window.removeEventListener('error', onError, true)
    window.removeEventListener('unhandledrejection', onRejection)
  }
}
