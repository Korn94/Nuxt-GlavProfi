/**
 * 📍 Файл: `server/utils/portfolioCaseCache.ts`
 *
 * Назначение: инвалидация SWR-кэша эндпоинта `GET /api/portfolio/[slug]`.
 *
 * ⚠️ Зачем это нужно:
 * `server/api/portfolio/[slug]/index.get.ts` обёрнут в `defineCachedEventHandler`
 * (group 'portfolio', name 'case', swr, maxAge 300, staleMaxAge 3600). Nitro сам
 * кэш при записи в БД НЕ сбрасывает, поэтому после сохранения кейса публичная
 * страница `/projects/[slug]` и форма редактирования ещё до 5 минут отдают
 * старый текст (описания, название, адрес, meta и т.д.).
 *
 * Ключ кэша в хранилище `cache` строится так (см. nitropack/runtime/internal/cache):
 *   `/cache:<group>:<name>:<getKey() + ".json">`
 * unstorage fs-драйвер заменяет ':' на '/', поэтому `useStorage('cache')`
 * видит запись как `portfolio:case:<id>.json`.
 * Чтобы ключ был предсказуемым, в index.get.ts задан `name: 'case'` и
 * `getKey: () => portfolioCaseCacheId(slug)`.
 */

/** group кэша кейса — должен совпадать с index.get.ts */
export const PORTFOLIO_CASE_CACHE_GROUP = 'portfolio'

/** name кэша кейса — должен совпадать с index.get.ts */
export const PORTFOLIO_CASE_CACHE_NAME = 'case'

/**
 * Приводит slug к виду, который переживает `escapeKey()` из Nitro
 * (там вырезается всё, что не `\w`).
 *
 * Дефис меняем на подчёркивание: иначе slug'и `fora-bank` и `forabank`
 * дали бы одинаковый ключ кэша.
 */
export function portfolioCaseCacheId(slug: string): string {
  return String(slug).replace(/-/g, '_').replace(/\W/g, '')
}

/** Полный ключ записи кэша внутри хранилища `cache` */
export function portfolioCaseCacheKey(slug: string): string {
  return `${PORTFOLIO_CASE_CACHE_GROUP}:${PORTFOLIO_CASE_CACHE_NAME}:${portfolioCaseCacheId(slug)}.json`
}

/**
 * Удаляет записи кэша для перечисленных slug'ов.
 *
 * Никогда не бросает исключение: кэш — не критичные данные, ошибка очистки
 * не должна ломать ответ на успешно сохранённый кейс.
 */
export async function purgePortfolioCaseCache(
  ...slugs: Array<string | null | undefined>
): Promise<void> {
  const keys = [
    ...new Set(
      slugs
        .filter((slug): slug is string => typeof slug === 'string' && slug.trim() !== '')
        .map((slug) => portfolioCaseCacheKey(slug))
    )
  ]

  if (keys.length === 0) return

  await Promise.all(
    keys.map((key) =>
      useStorage('cache').removeItem(key).catch((error) => {
        console.warn(`[Portfolio/Cache] ⚠️ Не удалось очистить запись кэша ${key}:`, error)
      })
    )
  )

  console.log(`[Portfolio/Cache] 🧹 Кэш кейсов очищен: ${keys.join(', ')}`)
}
