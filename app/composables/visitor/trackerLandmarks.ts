// app/composables/visitor/trackerLandmarks.ts
/**
 * Секции-ориентиры страницы для карты скролла.
 *
 * Один раз за сессию на путь собираем видимые секции (top в % от прокручиваемой
 * высоты — та же шкала, что у maxScrollPct) и отправляем в /api/visitors/ux.
 * Сервер хранит последнюю схему на путь × устройство (site_page_landmarks),
 * а UI показывает «до какого блока доскроллило N%».
 *
 * Запускается в простое (requestIdleCallback), чтобы не мешать загрузке страницы.
 */

import { queueLandmarks } from './uxQueue'

/** Сколько секций максимум отправляем */
export const MAX_LANDMARKS = 24
/** Сколько раз пробуем собрать секции, если DOM ещё не готов (ленивая страница) */
const MAX_ATTEMPTS = 3
/** Пауза между попытками, мс */
const RETRY_DELAY_MS = 800

/** Куда уже отправляли ориентиры в этой вкладке (один раз на путь за сессию) */
const sentPaths = new Set<string>()

function cleanLabel(value: unknown): string {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 80)
}

/** Нормализованный ключ пути (без query/hash и хвостового слэша) */
function pathKey(path: string): string {
  const base = (path || '/').split('#')[0]!.split('?')[0]!.trim() || '/'
  const withSlash = base.startsWith('/') ? base : `/${base}`
  return (withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash).slice(0, 300) || '/'
}

/** Секции страницы: явная разметка → секции в main → любые вне шапки/подвала */
function sectionNodes(): Element[] {
  const marked = Array.from(document.querySelectorAll('[data-scroll-section]'))
  if (marked.length) return marked
  const inMain = Array.from(document.querySelectorAll('main section'))
  if (inMain.length) return inMain
  return Array.from(document.querySelectorAll('section'))
    .filter(el => !el.closest('header, footer, nav, dialog, [role="dialog"]'))
}

/**
 * Собрать секции текущей страницы и положить в очередь.
 *
 * Позиции секций пишутся в двух шкалах:
 * - top    — % от прокручиваемой высоты (scrollHeight − viewport), как maxScrollPct;
 * - docTop — % от полной высоты документа, как координаты тепловой карты кликов.
 *
 * @returns true — отправлено (или уже отправляли); false — DOM ещё не готов / путь сменился
 */
export function collectLandmarks(path: string, force = false): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true
  const key = pathKey(path)
  if (!force && sentPaths.has(key)) return true

  // Маршрут уже другой (ленивая страница ещё не отрисована): не приписываем
  // секции предыдущей страницы новому пути — попробуем ещё раз позже
  if (pathKey(window.location.pathname || '/') !== key) return false

  const docHeight = Math.max(1, document.documentElement.scrollHeight)
  const scrollable = Math.max(1, docHeight - window.innerHeight)
  const nodes = sectionNodes()
  if (!nodes.length) return false

  const items: Array<{ id?: string; label: string; top: number; docTop: number }> = []
  const used = new Set<string>()

  for (const node of nodes) {
    const el = node as HTMLElement
    const rect = el.getBoundingClientRect()
    if (rect.height < 40) continue
    if (rect.width === 0 && rect.height === 0) continue

    const heading = el.querySelector('h1, h2, h3, [data-section-title]')
    const label = cleanLabel(
      el.dataset.scrollSection ||
      heading?.textContent ||
      el.getAttribute('aria-label') ||
      el.id ||
      ''
    )
    if (!label) continue

    const absTop = rect.top + window.scrollY
    const top = Math.min(100, Math.max(0, Math.round((absTop / scrollable) * 100)))
    const docTop = Math.min(100, Math.max(0, Math.round((absTop / docHeight) * 100)))
    const itemKey = `${label}|${top}`
    if (used.has(itemKey)) continue
    used.add(itemKey)
    items.push({ id: el.id || undefined, label, top, docTop })
    if (items.length >= MAX_LANDMARKS * 2) break
  }

  if (!items.length) return false

  // Сверху вниз; слишком близкие позиции (вложенные секции) схлопываем
  items.sort((a, b) => a.top - b.top)
  const filtered = items
    .filter((item, index, arr) => index === 0 || item.top - arr[index - 1]!.top >= 3)
    .slice(0, MAX_LANDMARKS)
  if (!filtered.length) return false

  sentPaths.add(key)
  queueLandmarks(path, filtered)
  return true
}

/** Запланировать сбор в простое (после гидратации/перехода); при неготовом DOM — повторы */
export function scheduleLandmarks(path: string): void {
  if (typeof window === 'undefined') return
  let attemptsLeft = MAX_ATTEMPTS - 1

  const attempt = (): void => {
    let done = false
    try {
      done = collectLandmarks(path)
    } catch {
      done = false
    }
    if (done || attemptsLeft <= 0) return
    attemptsLeft--
    window.setTimeout(attempt, RETRY_DELAY_MS)
  }

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => attempt(), { timeout: 2500 })
  } else {
    window.setTimeout(attempt, 1200)
  }
}

/** Сброс отправленных путей (новый старт трекинга) */
export function resetLandmarksState(): void {
  sentPaths.clear()
}
