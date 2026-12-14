// app/utils/pricePayload.ts
/**
 * 🪶 Сжатие дерева прайса для публичной страницы `/prices/<slug>`.
 *
 * Зачем: ответ `/api/price/list/<slug>` попадает в `__NUXT_DATA__` ДВАЖДЫ —
 *   • как результат `useAsyncData` (сырой ответ API, `priceData`);
 *   • как состояние Pinia (`price-data.works`, уже через `transformPriceData`).
 * Это подтверждается кодом `@pinia/nuxt` (`dist/runtime/plugin.js`, хук
 * `app:rendered`: `nuxtApp.payload.pinia = toRaw(nuxtApp.$pinia).state.value`),
 * а не догадками.
 *
 * Что убираем и почему это безопасно:
 *   • `createdAt` — на публичной странице не читается НИГДЕ (в прайсе оно
 *     пишется только при оптимистичном создании в `usePriceDataStore`, а в
 *     кабинете используются собственные эндпоинты `/api/price/<entity>/<id>`);
 *   • `pageId` у категории — тоже не читается: `prices/index.vue` берёт
 *     `currentPageId` из пропа `categories`, а не из дерева;
 *   • `metaKeywords` страницы — тег не учитывается ни Google, ни Яндексом
 *     (см. комментарий в `usePriceSeo.ts`), в UI не выводится;
 *   • `updatedAt` узлов дерева — читается ТОЛЬКО как максимум для бейджа
 *     «Обновлено» и `dateModified` в JSON-LD (`maxPriceTreeUpdatedAt`), поэтому
 *     в стор вместо 447 дат уходит один скаляр `treeUpdatedAt` (его считает
 *     `usePriceStores.ts` по сырому ответу API ДО этой функции). `updatedAt`
 *     самой страницы приходит отдельно из `/api/price/pages` — он не тронут;
 *   • `subCategoryId` у работы — дублирует вложенность (работа уже лежит внутри
 *     своей подкатегории) и в UI/сторе не читается.
 *
 * ⚠️ Почему выигрыш есть, хотя строки в devalue дедуплицируются: `createdAt` и
 * `updatedAt` в боевой БД почти уникальны у каждой записи (проверено: 389
 * уникальных `updatedAt` на 447 узлов в «Отделочных работах»), поэтому каждая
 * дата лежит в payload отдельной строкой и дедупликация её не сжимает.
 *
 * `details` / `dopworks` остаются массивами: стор читает их без `?? []`
 * в `findDetail` / `addDetail`, и структуру ответа менять нельзя.
 */
import type { ApiPriceListResponse } from 'stores/price/types'

/** Удаляет перечисленные ключи у плоского узла, не мутируя исходный объект. */
function omitKeys<T extends object>(node: T, keys: readonly string[]): T {
  const clone = { ...node } as Record<string, unknown>
  for (const key of keys) delete clone[key]
  return clone as T
}

const PAGE_OMIT = ['createdAt', 'metaKeywords', 'updatedAt'] as const
const CATEGORY_OMIT = ['createdAt', 'pageId', 'updatedAt'] as const
const NODE_OMIT = ['createdAt', 'updatedAt', 'subCategoryId'] as const

/**
 * Возвращает копию ответа API без полей, которые публичная страница
 * не использует. Исходный объект не мутируется: его может держать кэш
 * `useAsyncData` при повторной ревалидации.
 */
export function stripPricePayload(
  payload: ApiPriceListResponse | null | undefined,
): ApiPriceListResponse | null {
  if (!payload) return null

  const page = omitKeys(payload, PAGE_OMIT)

  page.categories = (payload.categories ?? []).map((category) => {
    const slimCategory = omitKeys(category, CATEGORY_OMIT)

    slimCategory.subcategories = (category.subcategories ?? []).map((subcategory) => {
      const slimSubcategory = omitKeys(subcategory, NODE_OMIT)

      slimSubcategory.items = (subcategory.items ?? []).map((item) => {
        const slimItem = omitKeys(item, NODE_OMIT)
        slimItem.details = (item.details ?? []).map(detail => omitKeys(detail, NODE_OMIT))
        slimItem.dopworks = (item.dopworks ?? []).map(dopwork => omitKeys(dopwork, NODE_OMIT))
        return slimItem
      })

      return slimSubcategory
    })

    return slimCategory
  })

  return page
}
