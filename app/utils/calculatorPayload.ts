// app/utils/calculatorPayload.ts
/**
 * 🪶 Сжатие ответа `/api/price/calc/otdelochnye-raboty` для публичных страниц.
 *
 * Зачем: этот ответ попадает в `__NUXT_DATA__` (ключ `price-fetcher-calculator`)
 * и на страницах `/remont-pomescheniy/*` и `/vidy-rabot/*` занимает ~59 КБ.
 * Позиции прайса уже лежат внутри `subcategories`/`categories`, поэтому поля
 * `sub_category_id` и `category_id` в каждой позиции дублируют структуру:
 * ~450 позиций дают ~17 КБ лишних ключей в payload.
 *
 * Кто что читает из позиции:
 * - `usePriceRawFetcher` (PriceListTable): `id`, `name`, `unit`, `price`;
 * - `normalizeItem` (секции калькулятора): те же поля + id категории/
 *   подкатегории, которые берутся из параметров обхода дерева.
 *
 * `order` в API-ответе отсутствует и раньше не приходил — не добавляем.
 */
import type { DBPriceItem, PriceApiResponse } from '~/types/calculator'

/** Оставляет только поля, которые реально читают публичные блоки */
function slimItem(item: DBPriceItem): DBPriceItem {
  return {
    id: item.id,
    name: item.name,
    unit: item.unit,
    price: item.price,
  }
}

/**
 * Возвращает копию ответа API без дублирующих полей позиций.
 * Исходный объект не мутируется: его может держать кэш `useFetch`
 * при повторной ревалидации.
 */
export function stripCalculatorPayload(
  payload: PriceApiResponse | null | undefined,
): PriceApiResponse | null {
  if (!payload?.categories) return payload ?? null

  return {
    categories: payload.categories.map((category) => ({
      id: category.id,
      name: category.name,
      subcategories: (category.subcategories ?? []).map((subcategory) => ({
        id: subcategory.id,
        name: subcategory.name,
        items: (subcategory.items ?? []).map(slimItem),
      })),
    })),
  }
}
