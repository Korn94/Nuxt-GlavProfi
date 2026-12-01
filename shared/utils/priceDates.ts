// shared/utils/priceDates.ts
/**
 * 📅 Единый расчёт «дата последнего изменения прайс-листа».
 *
 * Зачем отдельный модуль: одна и та же дата считалась в трёх местах по-своему,
 * и значения расходились.
 *   1. app/components/pages/public/prices/index.vue — бейдж «Обновлено»:
 *      обход дерева (категории → подкатегории → работы → детали / доп. работы),
 *      но БЕЗ `price_pages.updated_at`;
 *   2. app/composables/usePriceSeo.ts — `dateModified` в JSON-LD: тот же обход
 *      ПЛЮС `price_pages.updated_at`;
 *   3. server/api/__sitemap__/urls.get.ts — `lastmod` в sitemap.xml: плоские
 *      выборки `page_id + updated_at` по шести таблицам плюс сама страница.
 * Пользователь видел одну дату в бейдже, робот — другую в разметке и третью
 * в карте сайта. Теперь правило одно: максимум `updated_at` по странице и всем
 * её потомкам.
 *
 * ⚠️ `price_pages.updated_at` сам по себе для этой задачи не годится: правки
 * работ, деталей и подкатегорий его не трогают (см.
 * server/api/price/[entity]/[id].put.ts), поэтому дата страницы оставалась бы
 * датой создания. Но и исключать её нельзя: правка `meta_title` меняет именно
 * страницу, и `lastmod` обязан на это реагировать. Отсюда — МАКСИМУМ из двух
 * источников, а не выбор одного из них.
 *
 * Модуль чистый (без DOM, Nuxt и БД), поэтому используется и в app/, и в server/
 * — как shared/utils/priceFormat.ts.
 */

/** Значение даты из БД (Date | ISO/W3C-строка) → timestamp в мс. Пустое или невалидное → 0. */
export function toTimestamp(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0
  const date = value instanceof Date ? value : new Date(String(value))
  const time = date.getTime()
  return Number.isFinite(time) ? time : 0
}

/**
 * Структурные типы дерева прайса.
 *
 * Описаны «по минимуму» (только `updatedAt` и вложенность), а не через
 * `stores/price/types`: хелпер должен принимать и сырой ответ API
 * (`priceData.categories`), и дерево из Pinia (`dataStore.works`) — оба
 * структурно совместимы с этими интерфейсами.
 */
interface DatedNode {
  updatedAt?: unknown
}

interface DatedItemNode extends DatedNode {
  details?: DatedNode[] | null
  dopworks?: DatedNode[] | null
}

interface DatedSubcategoryNode extends DatedNode {
  items?: DatedItemNode[] | null
}

interface DatedCategoryNode extends DatedNode {
  subcategories?: DatedSubcategoryNode[] | null
}

/**
 * Максимум `updated_at` по дереву прайса: категории → подкатегории → работы →
 * детали / доп. работы. `updatedAt` самой страницы сюда НЕ входит — его
 * добавляет вызывающий код (`Math.max(..., toTimestamp(page.updatedAt))`),
 * потому что в бейдже, JSON-LD и sitemap страница берётся из разных источников.
 *
 * Обходятся ВСЕ узлы с `?? []` на каждом уровне: API отдаёт пустые массивы,
 * но оптимистичные операции стора могут оставить `undefined`.
 */
export function maxPriceTreeUpdatedAt(
  categories: ReadonlyArray<DatedCategoryNode> | null | undefined,
): number {
  let latest = 0

  const track = (node: DatedNode | null | undefined) => {
    const time = toTimestamp(node?.updatedAt)
    if (time > latest) latest = time
  }

  for (const category of categories ?? []) {
    track(category)
    for (const subcategory of category.subcategories ?? []) {
      track(subcategory)
      for (const item of subcategory.items ?? []) {
        track(item)
        for (const detail of item.details ?? []) track(detail)
        for (const dopwork of item.dopworks ?? []) track(dopwork)
      }
    }
  }

  return latest
}

/**
 * Формат «27.11.2026» для бейджа «Обновлено».
 *
 * ⚠️ `timeZone` обязателен: без него сервер (UTC) и браузер пользователя могут
 * отрендерить разные дни — это hydration mismatch и визуальный «прыжок» даты.
 *
 * Форматтер создаётся один раз на модуль, а не на каждый вызов, как было
 * в prices/index.vue.
 */
const MOSCOW_DATE_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Europe/Moscow',
})

/** timestamp (мс) → «27.11.2026». 0/невалидное значение → пустая строка. */
export function formatPriceUpdatedDate(time: number): string {
  if (!Number.isFinite(time) || time <= 0) return ''
  try {
    return MOSCOW_DATE_FORMATTER.format(new Date(time))
  } catch {
    return ''
  }
}
