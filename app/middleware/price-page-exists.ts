// app/middleware/price-page-exists.ts
/**
 * 🔎 Проверка существования раздела прайса ДО рендера страницы.
 *
 * ⚠️ Почему middleware, а не проверка внутри usePriceStores:
 * `/api/price/list/<slug>` для несуществующего раздела отвечает 404, но
 * `useAsyncData` НЕ пробрасывает ошибку обработчика — она складывается в
 * `asyncData.error` (node_modules/nuxt/dist/app/composables/asyncData.js),
 * а SSR дожидается промиса уже ПОСЛЕ setup (onServerPrefetch). То есть из
 * setup повлиять на HTTP-статус нельзя, и до этой правки любой
 * `/prices/<мусор>` отдавал **200** с fallback-H1 «Прайс-лист на ремонтные
 * работы в Рязани» и самореферентным canonical — бесконечное пространство
 * индексируемых страниц-дублей (проверено на проде:
 * /prices/net-takogo-razdela-123 → 200, 0 позиций).
 *
 * Middleware выполняется до setup и может бросить `createError` — app/error.vue
 * выставляет реальный статус ответа через `setResponseStatus`.
 *
 * ⚠️ Fail-open: если список страниц получить не удалось (сеть, 5xx, пустая БД),
 * 404 НЕ отдаём — иначе кратковременный сбой источника выбьет валидный раздел
 * из индекса Яндекса. Ровно та же логика, что в usePriceStores для 5xx.
 */
import { defineNuxtRouteMiddleware } from '#app'
import type { RouteLocationNormalized } from 'vue-router'

interface PricePageLite {
  slug?: string | null
}

/** Ключ useAsyncData, в котором страница держит список разделов прайса. */
const PAGE_LIST_KEY = 'price-pages'

export default defineNuxtRouteMiddleware(async (to: RouteLocationNormalized) => {
  const rawSlug = to.params.category
  const slug = String(Array.isArray(rawSlug) ? rawSlug[0] : rawSlug ?? '')

  // Пустой slug и «файловые» варианты (`/prices/foo.md`) обрабатываются
  // в usePriceStores: там на них отдаётся 404 без обращения к БД.
  if (!slug || slug.includes('.')) return

  // Список разделов мог приехать в payload (useAsyncData('price-pages')).
  // ⚠️ Кэш используется только как «положительная» проверка: если раздел в нём
  // есть — сразу пропускаем (без запроса). Если раздела в кэше нет, запрашиваем
  // заново: payload мог устареть (раздел добавили в CRM после загрузки страницы),
  // и ложный 404 на существующем разделе недопустим.
  const nuxtApp = useNuxtApp()
  const cachedPages = nuxtApp.payload.data?.[PAGE_LIST_KEY] as PricePageLite[] | undefined

  if (Array.isArray(cachedPages) && cachedPages.some(page => page.slug === slug)) return

  let pages: PricePageLite[] | null = null

  try {
    // Внутри SSR относительный $fetch идёт в обработчик напрямую
    // (без сети), а сам эндпоинт кэширован: defineCachedEventHandler, 60 c.
    pages = await $fetch<PricePageLite[]>('/api/price/pages')
  } catch (error) {
    console.error(
      '[Middleware/PricePageExists] Не удалось получить список разделов прайса:',
      error,
    )
    return
  }

  // Пустой список — это не «ни одного раздела не существует», а сбой источника.
  if (!Array.isArray(pages) || pages.length === 0) return

  if (!pages.some(page => page.slug === slug)) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Страница прайс-листа не найдена',
      message: `Раздел прайса «${slug}» не найден`,
    })
  }
})
