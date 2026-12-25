// server/utils/pagination.ts
/**
 * Назначение: Нормализация параметров постраничной выдачи списков
 * (`limit` / `offset` из query-строки).
 *
 * Зачем: значения приходят из query как строки и могут быть любыми
 * (пусто, отрицательные, NaN, гигантский лимит). Нормализация защищает
 * SQL-запрос от `LIMIT -5` и от выгрузки всей таблицы одним запросом.
 *
 * Контракт совпадает с пагинацией списка счетов (InvoiceService.list):
 * limit по умолчанию 50, максимум 200; offset по умолчанию 0.
 *
 * @example
 *   const limit = normalizeListLimit(query.limit)   // '20' → 20, '' → 50, 9999 → 200
 *   const offset = normalizeListOffset(query.offset) // '40' → 40, '-3' → 0
 */

/** Размер страницы по умолчанию и максимум (как у списка счетов) */
export const DEFAULT_LIST_LIMIT = 50
export const MAX_LIST_LIMIT = 200

/**
 * Нормализует размер страницы.
 * Невалидное / нечисловое / ≤ 0 → `defaultValue`; больше максимума → максимум.
 */
export function normalizeListLimit(
  value: unknown,
  defaultValue: number = DEFAULT_LIST_LIMIT,
  max: number = MAX_LIST_LIMIT
): number {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return defaultValue
  return Math.min(Math.floor(num), max)
}

/**
 * Нормализует смещение. Невалидное / нечисловое / ≤ 0 → 0.
 */
export function normalizeListOffset(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return 0
  return Math.floor(num)
}
