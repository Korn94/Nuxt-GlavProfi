// app/composables/usePriceSeo.ts
/**
 * 🔍 SEO-композабл для страниц прайс-листа.
 *
 * Отвечает за:
 * - Генерацию мета-тегов (title, description, og:image)
 * - Формирование JSON-LD микроразметки (Schema.org) для поисковиков
 *
 * 🕸️ JSON-LD: единый `@graph` (Service → BreadcrumbList → ItemList категорий)
 * по тому же паттерну, что usePageSeo / useWorkTypeSeo. По-позиционных `Offer`
 * здесь сознательно нет: 370 узлов на страницу с `price: 0` и `unitText`
 * вида «м² +» невалидны. Сводку цен даёт `AggregateOffer`: lowPrice/highPrice/
 * offerCount считаются по ОДНОМУ набору позиций и без единиц измерения
 * (единицы в прайсе смешанные — «м²», «шт», «узел», «от»). Подробности —
 * в комментарии у priceRange и jsonLdSchema.
 *
 * ВАЖНО: Не делает HTTP-запросов самостоятельно.
 * Принимает уже загруженные данные со страницы (pagesData и pricePayload),
 * что предотвращает дублирование запросов и проблемы с SSR.
 *
 * ИСТОЧНИК ТИПОВ: ~/stores/price/types (единый источник истины)
 */

import { computed, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { useHead, useRuntimeConfig } from 'nuxt/app'
import { usePriceDataStore } from 'stores/price'
import type { PricePage } from 'stores/price/types'
import { organizationId } from '~/utils/organizationSchema'
import { getPricesHeroContent } from '~/components/pages/public/prices/data/pricesContent'
import { getPricesFaqContent } from '~/components/pages/public/prices/data/pricesFaq'
import { isStandalonePricedPosition } from 'shared/utils/priceFormat'
import { htmlToPlainText } from 'shared/utils/htmlText'
import { toTimestamp } from 'shared/utils/priceDates'

/**
 * Год в заголовках и описаниях. Не хардкодим: статичный «2026» через месяц
 * превращается в ложную информацию, которую видят и пользователи, и роботы.
 *
 * ⚠️ Считается НА КАЖДЫЙ ВЫЗОВ, а не один раз при импорте модуля: SSR-процесс
 * живёт недели, и константа, вычисленная при старте, 1 января продолжала бы
 * отдавать прошлый год — в title, description и JSON-LD, расходясь с клиентом
 * при гидратации.
 */
function currentYear(): number {
  return new Date().getFullYear()
}

/**
 * Очистка мета-значений.
 *
 * `/api/price/pages` раньше возвращал сгенерированные заглушки
 * («Описание для Отделочные работы», «ключевые, слова, для …»),
 * и они попадали в `<meta name="description">` — такой сниппет хуже,
 * чем отсутствие описания. Теперь заглушки отфильтрованы ещё и здесь:
 * если в БД поле пустое, работает осмысленный текст из словаря ниже.
 */
function cleanMeta(value?: string | null): string | undefined {
  const text = (value ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return undefined
  if (/^описание для /i.test(text)) return undefined
  if (/^ключевые, слова/i.test(text)) return undefined
  return text
}

/**
 * Актуализация года в мета-текстах из БД.
 *
 * Тексты в `price_pages.meta_title` / `meta_description` правятся вручную и
 * почти всегда содержат год: «Цены на Отделочные работы 2026». Без этой
 * замены 1 января title и description начинают врать.
 * Меняем ТОЛЬКО прошлый год (2026 → 2027), чтобы не задеть «с 2014 года»,
 * «гарантия 3 года» и прочие исторические даты.
 */
function withActualYear(text: string): string {
  const year = currentYear()
  return text.replace(
    new RegExp(`\\b${year - 1}\\b`, 'g'),
    String(year),
  )
}

/**
 * SEO-хук для страницы прайс-листа.
 *
 * @param currentSlug - Текущий slug категории (Ref/computed или getter —
 *   вычисляется внутри, чтобы title/JSON-LD обновлялись при клиентском
 *   переходе между /prices/<slug> без перезагрузки страницы)
 * @param pagesData - Ref со списком всех страниц прайс-листа (навигация + мета)
 *
 * ⚠️ Дерево позиций приходит НЕ параметром: оно берётся из Pinia-стора
 * `price-data` (см. `priceCategories` ниже). В payload `useAsyncData` его больше
 * нет — там остаётся только флаг роли.
 */
export function usePriceSeo(
  currentSlug: MaybeRefOrGetter<string>,
  pagesData: Ref<PricePage[] | null | undefined>,
) {
  const dataStore = usePriceDataStore()
  const slug = computed(() => String(toValue(currentSlug) ?? '').trim())

  /**
   * ⚠️ `useRuntimeConfig()` читаем здесь, в setup.
   * Раньше он вызывался внутри computed JSON-LD, который вычислялся сразу при
   * создании useHead-объекта. После перехода на функцию-геттер computed
   * выполняется уже во время рендера head — вне Nuxt-контекста, и падал
   * с «A composable that requires access to the Nuxt instance…».
   */
  const siteUrl = useRuntimeConfig().public.siteUrl

  // ========================================
  // 📊 ВЫЧИСЛЯЕМЫЕ СВОЙСТВА
  // ========================================
  const currentPage = computed(() =>
    pagesData.value?.find(p => p.slug === slug.value) || null,
  )

  /**
   * Дерево прайса — из Pinia-стора `price-data`, а не из результата
   * `useAsyncData`.
   *
   * ⚠️ Причина: дерево в payload `useAsyncData` было ВТОРОЙ копией того же
   * дерева (первая — сериализованное состояние Pinia, плагин @pinia/nuxt,
   * хук `app:rendered`). На «Отделочных работах» вторая копия стоила ~96 КБ
   * несжатого JSON в каждом SSR-ответе. Поля те же: стор собирается из того же
   * ответа /api/price/list/<slug> (см. usePriceStores.ts → transform).
   */
  const priceCategories = computed(() => dataStore.works)

  // ⚡ Год для title/description считаем здесь, в setup (per-request на SSR),
  // а не константой модуля — см. `currentYear()` выше.
  const year = currentYear()

  // ✅ Заголовки по умолчанию (fallback, если metaTitle не задан в БД).
  // Формулировка совпадает с H1 в prices/data/pricesContent.ts.
  const categoryTitles: Record<string, string> = {
    'otdelochnye-raboty': `Прайс-лист на отделочные работы в Рязани — цены ${year}`,
    'plumbing': `Прайс-лист на сантехнические работы в Рязани — цены ${year}`,
    'electricity': `Прайс-лист на электромонтажные работы в Рязани — цены ${year}`,
  }

  // ✅ Описания по умолчанию (fallback, если metaDescription не задан в БД).
  // До 160–170 символов: длиннее Яндекс и Google обрезают в сниппете.
  const categoryDescriptions: Record<string, string> = {
    'otdelochnye-raboty': `Прайс-лист на отделочные работы в Рязани и области — ${year}. Цены за работу без материалов: штукатурка, шпаклёвка, покраска, плитка, ГКЛ. Смета в договоре.`,
    'plumbing': `Прайс-лист на сантехнические работы в Рязани — ${year}. Цены за работу: установка унитазов, ванн, смесителей, разводка труб. Материалы отдельно, смета в договоре.`,
    'electricity': `Прайс-лист на электромонтажные работы в Рязани — ${year}. Цены за работу: розетки, выключатели, щиты, кабельные линии, освещение. Материалы отдельно, смета в договоре.`,
  }

  // ✅ Приоритет: metaTitle из БД → словарь → дефолт
  // Бренд «| ГлавПрофи» добавляет titleTemplate в app.vue — здесь его нет.
  const pageTitle = computed(() => {
    const fromDb = cleanMeta(currentPage.value?.metaTitle)
    if (fromDb) return withActualYear(fromDb)

    return (
      categoryTitles[slug.value] ||
      `Прайс-лист на ремонтные работы в Рязани — цены ${year}`
    )
  })

  // ✅ Описание: metaDescription из БД → словарь → дефолт
  // ⚠️ Раньше вторым приоритетом был `metaDescription` из ответа
  // /api/price/list/<slug>. Это ровно то же поле `price_pages`, что и в списке
  // страниц (`currentPage`), поэтому отдельный источник больше не нужен —
  // дерево прайса из payload useAsyncData убрано.
  const pageDescription = computed(() => {
    const fromDb = cleanMeta(currentPage.value?.metaDescription)

    if (fromDb) return withActualYear(fromDb)

    return (
      categoryDescriptions[slug.value] ||
      `Актуальные цены ${year} на ремонтные работы в Рязани и области. Цены за работу без материалов, смета фиксируется в договоре.`
    )
  })

  /**
   * Название услуги для `Service.name`.
   *
   * ⚠️ Раньше здесь стоял `pageTitle` («Цены на отделочные работы 2026 в
   * Рязани») — то есть SEO-заголовок страницы, а не услуга. Название берём из
   * видимого H1 (`pricesContent` → `h1.accent`: «отделочные работы»), приводя
   * первую букву к заглавной; новых формулировок не появляется.
   */
  const serviceName = computed(() => {
    const accent = getPricesHeroContent(slug.value).h1.accent.trim()
    if (!accent) return currentPage.value?.title ?? 'Ремонтные работы'
    return accent.charAt(0).toUpperCase() + accent.slice(1)
  })

  /**
   * ❓ FAQ раздела — тот же объект, что рендерит `FAQBlock` на странице.
   *
   * ⚠️ Тексты НЕ дублируются здесь и не собираются отдельно: источник —
   * `prices/data/pricesFaq.ts`, общий для страницы и JSON-LD. Иначе рано или
   * поздно видимый ответ и `acceptedAnswer.text` разойдутся (и поисковик
   * получит два разных ответа на один вопрос), а правка текста в одном месте
   * оставит устаревшую копию в другом.
   *
   * 💰 `priceCategories` — дерево `price_items` из БД (Pinia). Ответы FAQ
   * подставляют цены по `id` работы, поэтому при правке цены в CRM меняются
   * и таблица прайса, и цифры в вопросах.
   */
  const faqContent = computed(() =>
    getPricesFaqContent(slug.value, priceCategories.value),
  )

  // ========================================
  // 🕸️ ГЕНЕРАЦИЯ JSON-LD (Schema.org)
  // ========================================
  /** Базовый адрес без завершающего слэша — из него строятся все @id. */
  const siteBase = String(siteUrl || '').replace(/\/+$/, '')
  /** Канонический URL текущего раздела прайса. */
  const pageUrl = computed(() => `${siteBase}/prices/${slug.value}`)

  /**
   * Дата последнего изменения прайса — максимум `updated_at` по странице,
   * категориям, подкатегориям, работам, деталям и доп. работам.
   *
   * `price_pages.updated_at` правки работ НЕ трогает (см.
   * server/api/price/[entity]/[id].put.ts), поэтому брать только его нельзя:
   * в `dateModified` уехала бы дата создания страницы. Но и отбрасывать его
   * нельзя — правка `meta_title` меняет именно страницу. Поэтому максимум по
   * двум источникам, ровно как в бейдже «Обновлено» (prices/index.vue) и в
   * `lastmod` карты сайта (server/api/__sitemap__/urls.get.ts). Расчёт общий —
   * shared/utils/priceDates.ts.
   *
   * ⚠️ Максимум по дереву берём из `dataStore.treeUpdatedAt`: `updatedAt` узлов
   * вырезается из payload (app/utils/pricePayload.ts), а скаляр считается на
   * сервере до вырезания (`usePriceStores.ts` → `maxPriceTreeUpdatedAt`).
   */
  const dateModified = computed<string | undefined>(() => {
    const latest = Math.max(
      dataStore.treeUpdatedAt,
      toTimestamp(currentPage.value?.updatedAt),
    )

    return latest ? new Date(latest).toISOString() : undefined
  })

  interface PriceRangeSummary {
    lowPrice: number
    highPrice: number
    offerCount: number
  }

  /**
   * Машинная сводка цен раздела для Schema.org → `AggregateOffer`.
   *
   * ⚠️ Это НЕ источник ценового сниппета. Для услуг ни Google, ни Яндекс не
   * строят price-сниппет из `AggregateOffer` — сводка нужна, чтобы робот получил
   * порядок цен и количество позиций одной машиночитаемой записью, не разбирая
   * 370 строк таблицы.
   *
   * Набор ОДИН для lowPrice, highPrice и offerCount: самостоятельные позиции
   * раздела — цена > 0 и единица без «+» (доплата к базовой цене самостоятельной
   * ценой не является). Раньше lowPrice/highPrice считались по самой массовой
   * единице («м²»), а offerCount — по всем ненулевым позициям: в одной сводке
   * оказывались цифры про разные наборы (у «Отделочных» high выходил 4 500,
   * хотя в разделе есть позиция на 30 000).
   *
   * Единицы в прайсе смешанные (м², шт, узел, «от»), поэтому unitText и
   * priceSpecification в AggregateOffer НЕ публикуются: один unitText на
   * смешанный диапазон — это неверная информация.
   *
   * Боевые значения (сверено с /api/price/list/*):
   *   otdelochnye-raboty — 328 позиций, 50–30 000 ₽
   *   plumbing — 235, 120–90 000 ₽ · electricity — 233, 50–25 000 ₽
   */
  const priceRange = computed<PriceRangeSummary | null>(() => {
    let lowPrice = Number.POSITIVE_INFINITY
    let highPrice = 0
    let offerCount = 0

    for (const category of priceCategories.value) {
      for (const subcategory of category.subcategories ?? []) {
        for (const item of subcategory.items ?? []) {
          if (!isStandalonePricedPosition(item.price, item.unit)) continue

          const value = Number(item.price)
          offerCount += 1
          if (value < lowPrice) lowPrice = value
          if (value > highPrice) highPrice = value
        }
      }
    }

    if (offerCount === 0 || !Number.isFinite(lowPrice)) return null

    return { lowPrice, highPrice, offerCount }
  })
  const jsonLdSchema = computed(() => {
    const page = currentPage.value
    const categories = priceCategories.value
    const range = priceRange.value
    const url = pageUrl.value

    /**
     * Граф вместо одиночного узла — тот же паттерн, что в usePageSeo и
     * useWorkTypeSeo. `@id` узлов строятся от URL страницы, а организация
     * описывается ровно один раз — в app.vue (`#organization`).
     *
     * ⚠️ Здесь НЕТ по-позиционных `Offer`. Раньше на страницу уезжало
     * ~370 узлов `Offer` (108 КБ разметки), часть с `price: 0` и `unitText`
     * вида «м² +» / «от / шт» — такие узлы невалидны и отбрасываются
     * валидаторами. Полный перечень работ остаётся видимым текстом страницы
     * и в /llms-full.txt; в разметке — сводка по разделу и список категорий.
     */
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'Service',
        '@id': `${url}#service`,
        // ⚠️ `name` — название услуги, а не SEO-заголовок страницы (см. serviceName).
        name: serviceName.value,
        description: pageDescription.value,
        serviceType: page?.title ?? 'Ремонтные работы',
        url,
        ...(dateModified.value ? { dateModified: dateModified.value } : {}),
        provider: { '@id': organizationId(siteUrl) },
        areaServed: { '@type': 'City', name: 'Рязань' },
        ...(range
          ? {
              offers: {
                '@type': 'AggregateOffer',
                '@id': `${url}#offer`,
                priceCurrency: 'RUB',
                lowPrice: range.lowPrice,
                highPrice: range.highPrice,
                offerCount: range.offerCount,
                // ⚠️ unitText / priceSpecification намеренно отсутствуют:
                // в наборе смешаны «м²», «шт», «узел», «от», и один unitText
                // на такой диапазон — недостоверные данные для валидаторов.
              },
            }
          : {}),
      },
      {
        // Повторяет видимые хлебные крошки страницы (Breadcrumbs.vue).
        // ⚠️ Два уровня, без промежуточного «Цены»: он вёл на /prices/<основной
        // раздел>, то есть на тот же URL, на котором рендерился (self-URL в
        // BreadcrumbList — типичная ошибка валидаторов и пустая трата ссылочного
        // веса). Переходы между разделами даёт блок навигации на самой странице.
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Главная',
            item: `${siteBase}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: page?.title ?? 'Прайс-лист',
            item: url,
          },
        ],
      },
    ]

    // Категории раздела — с якорями, на которые ведёт оглавление страницы.
    if (categories.length > 0) {
      graph.push({
        '@type': 'ItemList',
        '@id': `${url}#categories`,
        name: `Разделы прайс-листа: ${page?.title ?? ''}`.trim(),
        numberOfItems: categories.length,
        itemListElement: categories.map((category, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: category.name,
          url: `${url}#category-${category.id}`,
        })),
      })
    }

    /**
     * ❓ Вопросы и ответы — ровно те, что видны в блоке FAQ под прайсом.
     *
     * `@id` с якорем `#faq` — как в `useWorkTypeSeo`: узел принадлежит
     * странице, а не глобальному графу сайта. Узел добавляется только при
     * непустом списке: `mainEntity: []` — невалидный FAQPage.
     *
     * ⚠️ `text` очищается до plain text: в ответах `pricesFaq.ts` допустимы
     * ссылки (`<a>`) и `<strong>` — они нужны видимому блоку, но в
     * `acceptedAnswer.text` должны попасть только символы. `htmlToPlainText`
     * удаляет теги, сохраняя текст ссылки, поэтому видимый ответ и машинный
     * не расходятся по смыслу.
     */
    const faqItems = faqContent.value.items

    if (faqItems.length > 0) {
      graph.push({
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: faqItems.map(item => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: htmlToPlainText(item.answer),
          },
        })),
      })
    }

    return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
  })




  // ========================================
  // 🏷️ ПРИМЕНЕНИЕ МЕТА-ТЕГОВ
  // ========================================
  // ⚠️ useHead получает функцию-геттер, а не готовый объект: при клиентском
  // переходе /prices/plumbing → /prices/electricity компонент страницы
  // переиспользуется, и статический объект оставлял бы title/description
  // и JSON-LD от предыдущей категории.
  useHead(() => ({
    title: pageTitle.value,
    meta: [
      { name: 'description', content: pageDescription.value },
      { property: 'og:title', content: pageTitle.value },
      { property: 'og:description', content: pageDescription.value },
      // 1200×630: `og-image.jpg` — квадратный мастер (1200×1200), под OG он не подходит.
      // ⚠️ Домен берём из `siteBase` (runtimeConfig), а не хардкодом: иначе на
      // стенде og:image уезжает на прод-хост.
      { property: 'og:image', content: `${siteBase}/og-default.jpg` },
      // ⚠️ meta keywords убран: тег не учитывается ни Google, ни Яндексом.
    ],
    script: [
      {
        type: 'application/ld+json',
        key: 'price-schema',
        innerHTML: jsonLdSchema.value,
      },
    ],
  }))

  return { pageTitle, currentPage, jsonLdSchema }
}
