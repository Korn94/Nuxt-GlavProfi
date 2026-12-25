// app/composables/visitor/trackerClicks.ts
/**
 * Клики посетителя: тепловая карта (сетка 5% + цели), rage clicks и dead clicks.
 *
 * Всё на одном пассивном слушателе `click` (capture): сеть на каждый клик НЕ идёт —
 * сигналы копятся в uxQueue и уходят пакетом вместе с пингом/на pagehide.
 *
 * Rage: ≥ 3 клика за 1 с в радиусе 40 px (uxDetect.isRageBurst).
 * Dead: клик не по интерактивному элементу/по disabled-кнопке, и за 1 с страница
 * никак не отреагировала (ни мутаций DOM, ни смены URL).
 *
 * Зоны с атрибутом `data-ux-ignore` (карты, карусели, виджеты) не учитываются.
 */

import { queueClick, queueClickTarget, queueUxEvent } from './uxQueue'
import { DEAD_WAIT_MS, isRageBurst, type ClickPoint } from './uxDetect'

/** Интерактивные элементы: клик по ним — обычное действие, не dead click */
const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  '[role="button"]',
  'input[type="submit"]',
  'input[type="button"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'select',
  'textarea',
  'label',
  'summary'
].join(', ')

/** Сколько rage/dead событий максимум за один просмотр страницы */
const RAGE_PAGE_LIMIT = 5
const DEAD_PAGE_LIMIT = 5

/** Подпись элемента для аналитики: data-атрибут → aria-label → текст → тег (≤ 40 символов) */
export function describeElement(el: Element | null): string {
  if (!el) return ''
  const data = el.getAttribute('data-analytics') || el.getAttribute('data-track') || el.getAttribute('aria-label')
  if (data && data.trim()) return data.replace(/\s+/g, ' ').trim().slice(0, 40)
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
  if (text) return text.slice(0, 40)
  const tag = el.tagName ? el.tagName.toLowerCase() : 'element'
  const id = (el as HTMLElement).id ? `#${(el as HTMLElement).id}` : ''
  if (id) return `${tag}${id}`.slice(0, 40)
  const cls = typeof (el as HTMLElement).className === 'string'
    ? (el as HTMLElement).className.trim().split(/\s+/)[0]
    : ''
  return (cls ? `${tag}.${cls}` : tag).slice(0, 40)
}

/**
 * Запустить отслеживание кликов.
 * @param getPath возвращает путь текущей страницы (без query)
 * @returns функция остановки (снять слушатели/таймеры)
 */
export function startClickTracking(getPath: () => string): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}

  let recentClicks: ClickPoint[] = []
  let rageCount = 0
  let deadCount = 0
  let mutations = 0
  const deadTimers = new Set<ReturnType<typeof setTimeout>>()

  /**
   * Счётчик мутаций DOM — только на время окна ожидания dead click.
   * Держать MutationObserver на весь документ постоянно дорого (анимации/тикеры
   * дают мутации постоянно), поэтому подключаем его на ~1 с после клика по
   * не-интерактивному элементу и отключаем, когда окно закрылось.
   */
  let observer: MutationObserver | null = null

  const startObserver = (): void => {
    if (observer || typeof MutationObserver === 'undefined') return
    mutations = 0
    try {
      observer = new MutationObserver(() => { mutations++ })
      observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true })
    } catch {
      observer = null
    }
  }

  const stopObserverIfIdle = (): void => {
    if (!observer || deadTimers.size) return
    observer.disconnect()
    observer = null
  }

  function handleClick(event: MouseEvent): void {
    if (event.button !== 0) return
    const target = event.target instanceof Element ? event.target : null
    if (!target) return
    if (target.closest('[data-ux-ignore]')) return

    const path = getPath()
    const docWidth = Math.max(1, document.documentElement.scrollWidth || window.innerWidth)
    const docHeight = Math.max(1, document.documentElement.scrollHeight || window.innerHeight)

    // Тепловая карта: координаты в % документа (сетка 5% на клиенте)
    queueClick(path, (event.pageX / docWidth) * 100, (event.pageY / docHeight) * 100)

    const interactive = target.closest(INTERACTIVE_SELECTOR)
    if (interactive) {
      const label = describeElement(interactive)
      if (label) queueClickTarget(path, label)
    }

    // Rage: серия частых кликов в одну точку/элемент
    const now = Date.now()
    recentClicks.push({ t: now, x: event.pageX, y: event.pageY })
    if (recentClicks.length > 8) recentClicks = recentClicks.slice(-8)
    if (rageCount < RAGE_PAGE_LIMIT && isRageBurst(recentClicks)) {
      rageCount++
      queueUxEvent(path, {
        type: 'rage_click',
        target: describeElement(interactive || target),
        count: recentClicks.length
      })
      recentClicks = []
    }

    if (deadCount >= DEAD_PAGE_LIMIT) return

    // Клик по заблокированной кнопке — заведомо без реакции
    const disabled = target.closest('button:disabled, [aria-disabled="true"]') ||
      target.parentElement?.closest('button:disabled, [aria-disabled="true"]')
    if (disabled) {
      deadCount++
      queueUxEvent(path, { type: 'dead_click', target: describeElement(disabled), tag: 'disabled' })
      return
    }

    // Клик по интерактивному элементу — не dead
    if (interactive) return

    // Не интерактивный элемент: ждём секунду — была ли реакция страницы
    startObserver()
    const startedMutations = mutations
    const startedHref = window.location.href
    const timer = setTimeout(() => {
      deadTimers.delete(timer)
      const reacted = mutations !== startedMutations || window.location.href !== startedHref
      stopObserverIfIdle()
      if (document.visibilityState !== 'visible') return
      if (reacted) return
      if (deadCount >= DEAD_PAGE_LIMIT) return
      deadCount++
      queueUxEvent(path, {
        type: 'dead_click',
        target: describeElement(target),
        tag: target.tagName ? target.tagName.toLowerCase() : 'element'
      })
    }, DEAD_WAIT_MS)
    deadTimers.add(timer)
  }

  document.addEventListener('click', handleClick, true)

  return () => {
    document.removeEventListener('click', handleClick, true)
    observer?.disconnect()
    observer = null
    for (const timer of deadTimers) clearTimeout(timer)
    deadTimers.clear()
  }
}
