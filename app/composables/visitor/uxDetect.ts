// app/composables/visitor/uxDetect.ts
/**
 * Чистые эвристики распознавания проблемных кликов (без DOM и браузерных API).
 * Вынесено отдельно, чтобы покрывать тестами и легко менять пороги.
 */

/** Окно серии кликов для rage, мс */
export const RAGE_WINDOW_MS = 1000
/** Радиус (px), в котором клики считаются «в одну точку» */
export const RAGE_RADIUS_PX = 40
/** Сколько кликов за окно — уже «ярость» */
export const RAGE_MIN_CLICKS = 3
/** Сколько ждём реакцию страницы, чтобы признать клик «мёртвым», мс */
export const DEAD_WAIT_MS = 1000

export interface ClickPoint {
  /** Время клика, мс (Date.now()) */
  t: number
  /** Координаты в пикселях документа */
  x: number
  y: number
}

/**
 * Является ли последний клик частью серии rage:
 * не меньше RAGE_MIN_CLICKS кликов за RAGE_WINDOW_MS в пределах RAGE_RADIUS_PX.
 */
export function isRageBurst(clicks: ClickPoint[]): boolean {
  if (clicks.length < RAGE_MIN_CLICKS) return false
  const last = clicks[clicks.length - 1]
  if (!last) return false
  let near = 0
  for (const click of clicks) {
    if (last.t - click.t > RAGE_WINDOW_MS) continue
    if (Math.abs(last.x - click.x) > RAGE_RADIUS_PX) continue
    if (Math.abs(last.y - click.y) > RAGE_RADIUS_PX) continue
    near++
  }
  return near >= RAGE_MIN_CLICKS
}

/** Причина ошибки поля по атрибутам инпута (без значения) */
export function classifyFieldError(input: {
  type?: string | null
  name?: string | null
  valueMissing?: boolean
}): 'empty' | 'phone' | 'email' | 'other' {
  if (input.valueMissing) return 'empty'
  const type = (input.type || '').toLowerCase()
  const name = (input.name || '').toLowerCase()
  if (type === 'tel' || name.includes('phone') || name.includes('тел')) return 'phone'
  if (type === 'email' || name.includes('mail') || name.includes('почт')) return 'email'
  return 'other'
}

/**
 * Похоже ли сообщение ошибки на шум, который не относится к нашему коду:
 * расширения браузера, обрывы загрузки чанков, ResizeObserver и т.п.
 */
const NOISE_PATTERNS: RegExp[] = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /Loading chunk \d+ failed/i,
  /Loading CSS chunk/i,
  /Importing a module script failed/i,
  /Failed to fetch dynamically imported module/i,
  /Non-Error promise rejection captured/i,
  /^NetworkError/i
]

export function isIgnoredClientError(message: string, source?: string | null): boolean {
  const text = (message || '').trim()
  if (!text) return true
  if (NOISE_PATTERNS.some(re => re.test(text))) return true
  const src = source || ''
  // Скрипты расширений браузера
  if (/^(chrome|moz|safari|safari-web|webkit)-extension:|^extension:|^webkit-masked-url:/i.test(src)) return true
  return false
}
