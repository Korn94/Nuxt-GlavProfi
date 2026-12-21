// server/utils/authRouteRules.ts
/**
 * 🛡️ Чистая логика сопоставления путей API с правилами доступа.
 *
 * Вынесено из `server/middleware/auth.ts`, чтобы:
 * - правила можно было покрыть unit-тестами без поднятия Nitro;
 * - поведение матчинга было в одном месте.
 *
 * Ключевое правило: выигрывает САМОЕ СПЕЦИФИЧНОЕ совпавшее правило.
 * Раньше выигрывало первое по порядку объявления, и общий префикс
 * (`/api/objects`) затенял вложенные правила (`/api/objects/[id]/budget`),
 * из-за чего финансовые эндпоинты и мутации оставались под правом `view`.
 *
 * Fail-closed: если путь совпал с шаблоном, но для HTTP-метода ветки нет —
 * это `methodNotAllowed: true` (middleware вернёт 403), а не «правил нет».
 */

/** Требование к пути (совместимо с PathRequirement из middleware). */
export interface RouteRequirementLike {
  methods?: string[]
}

/** Убирает query-строку из пути запроса. */
export function getPathWithoutQuery(path: string): string {
  return path.split('?')[0] || ''
}

/**
 * Совпадает ли путь с шаблоном.
 * - шаблоны с `**` и `[param]` — регулярка (как раньше);
 * - простые шаблоны — префикс (`/api/objects` матчит `/api/objects/5`).
 */
export function matchPath(pattern: string, path: string): boolean {
  if (!pattern.includes('**') && !pattern.includes('[')) {
    return path === pattern || path.startsWith(pattern + '/') || path.startsWith(pattern)
  }

  let escaped = pattern.replace(/[-\/\\^$+?.()|{}]/g, '\\$&')
  escaped = escaped.replace(/\[[^\]]+\]/g, '[^/]+')
  escaped = escaped.replace(/\*\*/g, '.*')

  const regex = new RegExp(`^${escaped}$`)
  return regex.test(path)
}

/**
 * Вес специфичности шаблона: чем больше — тем «точнее» правило.
 * Точный сегмент (3) > динамический `[id]` (2) > `**` (1).
 */
export function patternSpecificity(pattern: string): number {
  return pattern
    .split('/')
    .filter(Boolean)
    .reduce((score, segment) => {
      if (segment === '**') return score + 1
      if (segment.includes('[')) return score + 2
      return score + 3
    }, 0)
}

export interface RequirementMatchResult<T> {
  requirement: T | null
  /**
   * Шаблон совпал по пути, но ни одна ветка `methods` не подошла под метод.
   * Fail-closed: это 403, а не «правил нет → доступ разрешён».
   */
  methodNotAllowed: boolean
}

/**
 * Найти требование для пути и HTTP-метода.
 * Выигрывает самое специфичное совпавшее правило (см. patternSpecificity).
 */
export function resolveRequirement<T extends RouteRequirementLike>(
  rules: Record<string, T | T[]>,
  path: string,
  method: string
): RequirementMatchResult<T> {
  const httpMethod = (method || 'GET').toUpperCase()
  let best: { requirement: T; specificity: number } | null = null
  let methodNotAllowed = false

  for (const [pattern, requirement] of Object.entries(rules)) {
    if (!matchPath(pattern, path)) continue

    const branches = Array.isArray(requirement) ? requirement : [requirement]
    const matched = branches.find(branch =>
      !branch.methods || branch.methods.map(m => m.toUpperCase()).includes(httpMethod)
    )

    if (!matched) {
      methodNotAllowed = true
      continue
    }

    const specificity = patternSpecificity(pattern)
    if (!best || specificity > best.specificity) {
      best = { requirement: matched, specificity }
    }
  }

  if (best) {
    return { requirement: best.requirement, methodNotAllowed: false }
  }

  return { requirement: null, methodNotAllowed }
}
