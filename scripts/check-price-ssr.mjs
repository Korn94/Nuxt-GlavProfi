#!/usr/bin/env node
/**
 * 🔍 Проверка SSR-разметки страниц прайса `/prices/<slug>`.
 *
 * Что проверяем и почему именно это:
 *  1. Строки прайса в HTML. Считаем именно DOM-строки (`class="work-item"`),
 *     а НЕ вхождения названий работ: те же названия дублируются в
 *     `__NUXT_DATA__` (payload гидратации), и проверка по тексту проходила бы
 *     даже при полностью пустом списке в разметке.
 *  2. Нет инлайнового `display: none` ВНУТРИ блока прайса. Именно так выглядел
 *     прежний `v-show`: позиции были в HTML, но помечены скрытыми. Теперь
 *     раскрытием управляет нативный `<details>`, у которого такого инлайнового
 *     стиля нет. Вне прайса `display:none` допустим (кнопка «наверх» и т. п.),
 *     поэтому область проверки ограничена контейнером `.price-list`.
 *  3. Есть `<details>` — по одному на подкатегорию.
 *  4. JSON-LD: парсится, содержит `AggregateOffer` с `lowPrice > 0`,
 *     без `price: 0` и без `unitText` со «+» или «от» (такие значения
 *     валидаторы Schema.org отбрасывают).
 *  5. `AggregateOffer` описывает ровно тот набор позиций, что лежит в БД:
 *     `lowPrice`/`highPrice`/`offerCount` пересчитываются из
 *     `/api/price/list/<slug>` по тому же правилу (цена > 0, единица без «+»).
 *     Именно эта проверка ловит рассинхрон «диапазон по м², count по всем».
 *  6. В `AggregateOffer` нет `unitText`/`priceSpecification` — единицы смешанные.
 *  7. `BreadcrumbList`: ровно 2 уровня (Главная → раздел), последний ведёт на
 *     саму страницу, промежуточные — не self-URL.
 *  8. Нет невалидной вложенности: внутри `.price-list` любой `<dl>` обязан быть
 *     строкой позиции (`work-item`) или детали (`sub-work-item`).
 *  9. Несуществующий раздел отдаёт 404, а не 200 (soft-404 → дубли в индексе).
 * 10. Дата актуализации одна на всех: `Service.dateModified` в JSON-LD равен
 *     максимуму `updated_at` по данным API И `<lastmod>` того же URL в
 *     /sitemap.xml. До правки эту дату считали три независимые реализации
 *     (бейдж «Обновлено», JSON-LD, sitemap) и значения расходились — проверка
 *     ловит повторное расхождение.
 * 11. FAQ блока под прайсом: `FAQPage` есть, количество вопросов в JSON-LD
 *     совпадает с видимым блоком, а `acceptedAnswer.text` — plain text без
 *     HTML-тегов. Видимые ответы рендерятся через `v-html` (там допустимы
 *     ссылки на соседние прайсы), но в Schema.org теги попадать не должны.
 *
 * ⚠️ Оговорка про кэши (проверка 10): sitemap кэшируется на час
 * (`sitemap.cacheMaxAgeSeconds` в nuxt.config.ts), а его источник URL — на
 * 10 минут (server/api/__sitemap__/urls.get.ts). Сразу после правки цены
 * проверка `lastmod` может быть красной до истечения TTL — это не регресс кода.
 *
 * Информационно (не влияет на код выхода): gzip-размер HTML, размер payload
 * гидратации и среднее число элементов на строку — метрики для контроля веса.
 *
 * Использование:
 *   node scripts/check-price-ssr.mjs                        # прод
 *   node scripts/check-price-ssr.mjs http://localhost:3000  # dev / preview
 *   PRICE_CHECK_BASE_URL=http://localhost:3000 npm run price:check
 *
 * Код выхода:
 *   0 — все проверки пройдены;
 *   1 — есть расхождения (печатается список).
 */
import process from 'node:process'
import { gzipSync } from 'node:zlib'

const baseUrl = (
  process.argv[2] ||
  process.env.PRICE_CHECK_BASE_URL ||
  'https://glavprofi.ru'
).replace(/\/+$/, '')

/** Разделы прайса, которые обязаны существовать (slug из price_pages). */
const SLUGS = ['otdelochnye-raboty', 'plumbing', 'electricity']

const TIMEOUT_MS = 30_000
const USER_AGENT = 'GlavProfi-price-ssr-checker'

async function fetchText(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT },
    })
    const body = await response.text()
    return { status: response.status, body }
  } finally {
    clearTimeout(timer)
  }
}

/** Кол-во DOM-строк прайса в готовом HTML. */
const countRows = (html) => (html.match(/class="work-item"/g) || []).length

/** Кол-во `<details>` — должно совпадать с числом подкатегорий. */
const countDetails = (html) => (html.match(/<details[\s>]/g) || []).length

/** Регион прайса: от контейнера `.price-list` до подвала. `null` — не найден. */
function priceRegion(html) {
  const start = html.indexOf('class="price-list"')
  if (start === -1) return null
  const footerStart = html.indexOf('<footer', start)
  return footerStart === -1 ? html.slice(start) : html.slice(start, footerStart)
}

/**
 * Путь без домена: локальная сборка отдаёт JSON-LD с прод-доменом
 * (runtimeConfig.public.siteUrl), поэтому сравнивать абсолютные URL нельзя.
 */
function pathOf(value) {
  try {
    return new URL(String(value)).pathname.replace(/\/+$/, '') || '/'
  } catch {
    return String(value)
  }
}

/**
 * Невалидные контейнеры списков внутри прайса.
 *
 * До правки в разметке были `<dl class="works-list">` и `<dl class="sub-items">`,
 * внутри которых лежат другие `<dl>` и `<p>` — по HTML-спеке `<dl>` этого не
 * допускает. Разрешённые `<dl>` в прайсе: строка позиции (`work-item`) и строка
 * детали/доп. работы (`sub-work-item`).
 */
function findForeignLists(region) {
  const tags = region.match(/<dl\b[^>]*>/g) || []
  return tags.filter(tag => !/\bclass="(?:work-item|sub-work-item)(?:[\s"])/.test(tag))
}

/** Элементов на строку прайса — метрика веса DOM (печатается, не валит). */
function elementsPerRow(region) {
  const rows = (region.match(/class="work-item"/g) || []).length
  if (rows === 0) return 0
  const tags = (region.match(/<[a-zA-Z][^>]*>/g) || []).length
  return Math.round((tags / rows) * 10) / 10
}

/** Размер payload гидратации (`__NUXT_DATA__`), КБ. */
function payloadKb(html) {
  const match = /id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)
  return match ? Math.round(match[1].length / 102.4) / 10 : 0
}

/** Размер HTML после gzip — то, что реально едет по сети, КБ. */
function gzipKb(html) {
  return Math.round(gzipSync(Buffer.from(html, 'utf8')).length / 102.4) / 10
}

/**
 * Скрытые инлайново элементы ВНУТРИ блока прайса.
 *
 * Считаем не по всей странице: вне прайса `display:none` — это норма
 * (например, кнопка «прокрутить вверх» скрыта до скролла). Область проверки —
 * от контейнера `.price-list` до подвала; `-1` означает, что контейнер
 * вообще не найден (тогда проверка бессмысленна и это тоже ошибка).
 */
function countHiddenInPriceList(html) {
  const start = html.indexOf('class="price-list"')
  if (start === -1) return -1

  const footerStart = html.indexOf('<footer', start)
  const region = footerStart === -1 ? html.slice(start) : html.slice(start, footerStart)

  return (region.match(/display:\s*none/gi) || []).length
}

/** Все блоки `<script type="application/ld+json">`. */
function extractJsonLd(html) {
  const blocks = []
  const re = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi
  let match
  while ((match = re.exec(html)) !== null) blocks.push(match[1])
  return blocks
}

/** Рекурсивный обход JSON-LD: все объекты, у которых `@type` совпадает. */
function findNodesByType(value, type, acc = []) {
  if (Array.isArray(value)) {
    for (const item of value) findNodesByType(item, type, acc)
    return acc
  }
  if (!value || typeof value !== 'object') return acc

  const nodeType = value['@type']
  if (nodeType === type || (Array.isArray(nodeType) && nodeType.includes(type))) {
    acc.push(value)
  }
  for (const nested of Object.values(value)) findNodesByType(nested, type, acc)
  return acc
}

/** Все значения по ключу (рекурсивно) — для `price` / `unitText`. */
function collectByKey(value, key, acc = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectByKey(item, key, acc)
    return acc
  }
  if (!value || typeof value !== 'object') return acc

  for (const [k, v] of Object.entries(value)) {
    if (k === key) acc.push(v)
    collectByKey(v, key, acc)
  }
  return acc
}

/** Позиции прайса и подкатегории по данным API — эталон для сверки. */
function readApiCounts(payload) {
  let items = 0
  let subcategories = 0

  for (const category of payload?.categories ?? []) {
    for (const subcategory of category.subcategories ?? []) {
      subcategories += 1
      items += (subcategory.items ?? []).length
    }
  }

  return { items, subcategories }
}

/**
 * Ожидаемая сводка цен по данным API — тот же набор, что считает usePriceSeo:
 * цена > 0 и единица без «+» (доплата к базовой цене самостоятельной не является).
 */
function readApiAggregate(payload) {
  let lowPrice = Number.POSITIVE_INFINITY
  let highPrice = 0
  let offerCount = 0

  for (const category of payload?.categories ?? []) {
    for (const subcategory of category.subcategories ?? []) {
      for (const item of subcategory.items ?? []) {
        const price = Number(item.price)
        if (!Number.isFinite(price) || price <= 0) continue
        if (String(item.unit ?? '').includes('+')) continue

        offerCount += 1
        if (price < lowPrice) lowPrice = price
        if (price > highPrice) highPrice = price
      }
    }
  }

  return offerCount === 0 ? null : { lowPrice, highPrice, offerCount }
}

/**
 * Ожидаемая дата последнего изменения прайса по данным API: максимум по самому
 * `updated_at` страницы и по всему дереву (категории → подкатегории → работы →
 * детали / доп. работы). Правило то же, что в `shared/utils/priceDates.ts`
 * (`maxPriceTreeUpdatedAt` + `toTimestamp(page.updatedAt)`).
 */
function readApiLatestUpdatedAt(payload) {
  let latest = 0

  const track = (value) => {
    if (!value) return
    const time = new Date(String(value)).getTime()
    if (Number.isFinite(time) && time > latest) latest = time
  }

  track(payload?.updatedAt)
  for (const category of payload?.categories ?? []) {
    track(category.updatedAt)
    for (const subcategory of category.subcategories ?? []) {
      track(subcategory.updatedAt)
      for (const item of subcategory.items ?? []) {
        track(item.updatedAt)
        for (const detail of item.details ?? []) track(detail.updatedAt)
        for (const dopwork of item.dopworks ?? []) track(dopwork.updatedAt)
      }
    }
  }

  return latest
}

/** Дата → ISO-строка для сравнения; невалидное значение → null. */
function isoOf(value) {
  if (!value) return null
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/**
 * `<url><loc/><lastmod/></url>` из /sitemap.xml → Map(путь → ISO-дата).
 * `loc` даётся вместе с доменом (site.url), поэтому ключ — путь (`pathOf`).
 */
async function readSitemapLastmod() {
  const map = new Map()

  try {
    const { status, body: xml } = await fetchText(`${baseUrl}/sitemap.xml`)
    if (status !== 200) return { map, error: `HTTP ${status}` }

    const re = /<url>([\s\S]*?)<\/url>/g
    let match
    while ((match = re.exec(xml)) !== null) {
      const block = match[1]
      const loc = /<loc>\s*([\s\S]*?)\s*<\/loc>/i.exec(block)?.[1]
      if (!loc) continue
      const lastmod = /<lastmod>\s*([\s\S]*?)\s*<\/lastmod>/i.exec(block)?.[1]
      map.set(pathOf(loc), lastmod ? isoOf(lastmod) : null)
    }

    return { map, error: null }
  } catch (error) {
    return { map, error: error.message }
  }
}

async function checkSlug(slug, sitemap) {
  const problems = []
  const pageUrl = `${baseUrl}/prices/${slug}`

  const { status, body: html } = await fetchText(pageUrl)
  if (status !== 200) {
    problems.push(`HTTP ${status} вместо 200`)
    return { slug, problems, stats: null }
  }

  // Эталон: сколько позиций реально лежит в БД
  let apiItems = null
  let apiSubcategories = null
  let apiAggregate = null
  let apiLatestUpdatedAt = null
  try {
    const { status: apiStatus, body } = await fetchText(`${baseUrl}/api/price/list/${slug}`)
    if (apiStatus === 200) {
      const payload = JSON.parse(body)
      const counts = readApiCounts(payload)
      apiItems = counts.items
      apiSubcategories = counts.subcategories
      apiAggregate = readApiAggregate(payload)
      apiLatestUpdatedAt = readApiLatestUpdatedAt(payload)
    } else {
      problems.push(`API /api/price/list/${slug} вернул HTTP ${apiStatus}`)
    }
  } catch (error) {
    problems.push(`Не удалось прочитать API: ${error.message}`)
  }

  const rows = countRows(html)
  const details = countDetails(html)
  const hiddenInList = countHiddenInPriceList(html)
  const region = priceRegion(html)
  const foreignLists = region ? findForeignLists(region) : []
  const nodesPerRow = region ? elementsPerRow(region) : 0

  if (rows === 0) {
    problems.push('в HTML нет ни одной строки class="work-item"')
  }
  if (apiItems !== null && rows !== apiItems) {
    problems.push(`строк в HTML ${rows}, а позиций в БД ${apiItems}`)
  }
  if (hiddenInList === -1) {
    problems.push('не найден контейнер .price-list — проверка скрытого контента не выполнена')
  } else if (hiddenInList > 0) {
    problems.push(`внутри прайса ${hiddenInList} элементов со скрытием через display:none`)
  }
  if (details === 0) {
    problems.push('нет ни одного <details> — подкатегории снова скрыты через v-show?')
  }
  if (apiSubcategories !== null && details !== apiSubcategories) {
    problems.push(`<details> ${details}, а подкатегорий в БД ${apiSubcategories}`)
  }
  if (foreignLists.length > 0) {
    const samples = [...new Set(foreignLists)].slice(0, 3).join(' ')
    problems.push(
      `невалидная вложенность списков: ${foreignLists.length} <dl> вне ` +
      `work-item/sub-work-item (${samples})`,
    )
  }

  // ── JSON-LD ──
  const blocks = extractJsonLd(html)
  if (blocks.length === 0) {
    problems.push('не найдено ни одного блока application/ld+json')
  }

  const parsed = []
  for (const [index, block] of blocks.entries()) {
    try {
      parsed.push(JSON.parse(block))
    } catch (error) {
      problems.push(`JSON-LD блок #${index + 1} не парсится: ${error.message}`)
    }
  }

  const aggregateOffers = parsed.flatMap(node => findNodesByType(node, 'AggregateOffer'))
  if (aggregateOffers.length === 0) {
    problems.push('в JSON-LD нет AggregateOffer — машиночитаемой сводки цен')
  } else {
    const offer = aggregateOffers[0]
    if (!(Number(offer.lowPrice) > 0)) {
      problems.push(`AggregateOffer.lowPrice = ${JSON.stringify(offer.lowPrice)}`)
    }
    if (!(Number(offer.highPrice) >= Number(offer.lowPrice))) {
      problems.push(`AggregateOffer.highPrice = ${JSON.stringify(offer.highPrice)}`)
    }
    if (!(Number(offer.offerCount) > 0)) {
      problems.push(`AggregateOffer.offerCount = ${JSON.stringify(offer.offerCount)}`)
    }
    if (offer.priceCurrency !== 'RUB') {
      problems.push(`AggregateOffer.priceCurrency = ${JSON.stringify(offer.priceCurrency)}`)
    }

    // Единицы в прайсе смешанные («м²», «шт», «узел», «от») — в сводке их быть не должно
    for (const forbidden of ['unitText', 'priceSpecification']) {
      if (forbidden in offer) {
        problems.push(`AggregateOffer.${forbidden}: единицы смешанные, публиковать нельзя`)
      }
    }

    // Сводка обязана описывать ровно тот набор, что в БД: иначе lowPrice/highPrice
    // считаются по одной выборке, а offerCount — по другой (так было до правки:
    // диапазон по «м²», количество — по всем ненулевым позициям).
    if (apiAggregate) {
      if (Number(offer.lowPrice) !== apiAggregate.lowPrice) {
        problems.push(
          `AggregateOffer.lowPrice = ${offer.lowPrice}, а по данным API ${apiAggregate.lowPrice}`,
        )
      }
      if (Number(offer.highPrice) !== apiAggregate.highPrice) {
        problems.push(
          `AggregateOffer.highPrice = ${offer.highPrice}, а по данным API ${apiAggregate.highPrice}`,
        )
      }
      if (Number(offer.offerCount) !== apiAggregate.offerCount) {
        problems.push(
          `AggregateOffer.offerCount = ${offer.offerCount}, а по данным API ${apiAggregate.offerCount}`,
        )
      }
    }
  }

  const zeroPrices = parsed
    .flatMap(node => collectByKey(node, 'price'))
    .filter(value => Number(value) === 0)
  if (zeroPrices.length > 0) {
    problems.push(`в JSON-LD ${zeroPrices.length} узлов с price: 0 (невалидный Offer)`)
  }

  const badUnits = parsed
    .flatMap(node => collectByKey(node, 'unitText'))
    .filter(value => {
      const text = String(value ?? '').trim().toLowerCase()
      return text.includes('+') || text.startsWith('от')
    })
  if (badUnits.length > 0) {
    problems.push(`в JSON-LD невалидный unitText: ${[...new Set(badUnits)].join(', ')}`)
  }

  // ── Хлебные крошки ──
  // Два уровня (Главная → раздел) и никаких self-URL: раньше средний уровень
  // «Цены» вёл на /prices/otdelochnye-raboty, то есть на ту же страницу.
  const breadcrumbs = parsed.flatMap(node => findNodesByType(node, 'BreadcrumbList'))
  if (breadcrumbs.length === 0) {
    problems.push('в JSON-LD нет BreadcrumbList')
  } else {
    const items = Array.isArray(breadcrumbs[0].itemListElement)
      ? breadcrumbs[0].itemListElement
      : []
    if (items.length !== 2) {
      problems.push(`BreadcrumbList: уровней ${items.length}, ожидается 2 (Главная → раздел)`)
    }

    const urls = items.map(item => String(item?.item ?? ''))
    const pagePath = pathOf(pageUrl)
    const lastUrl = urls[urls.length - 1]
    if (pathOf(lastUrl) !== pagePath) {
      problems.push(`BreadcrumbList: последний уровень ${JSON.stringify(lastUrl)} вместо ${pageUrl}`)
    }

    const selfLinks = urls.slice(0, -1).filter(url => pathOf(url) === pagePath)
    if (selfLinks.length > 0) {
      problems.push(`BreadcrumbList: ${selfLinks.length} промежуточных уровней ведут на саму страницу`)
    }
  }

  // ── FAQ блока под прайсом ──
  // Видимые ответы рендерятся через v-html (в них допустимы ссылки на соседние
  // прайсы), а в JSON-LD уходит plain text. Проверяем, что количество вопросов
  // совпадает и что разметка не утекла в acceptedAnswer.text.
  const faqPages = parsed.flatMap(node => findNodesByType(node, 'FAQPage'))
  const visibleQuestions = (html.match(/id="prices-faq-question-\d+"/g) || []).length

  if (faqPages.length === 0) {
    problems.push('в JSON-LD нет FAQPage — блок вопросов не попал в разметку')
  } else {
    const questions = Array.isArray(faqPages[0].mainEntity) ? faqPages[0].mainEntity : []

    if (questions.length === 0) {
      problems.push('FAQPage.mainEntity пуст — невалидный FAQPage')
    }
    if (visibleQuestions > 0 && questions.length !== visibleQuestions) {
      problems.push(
        `вопросов в JSON-LD ${questions.length}, а в блоке FAQ ${visibleQuestions}`,
      )
    }

    const answersWithTags = questions.filter(question =>
      /<\/?[a-z][^>]*>/i.test(String(question?.acceptedAnswer?.text ?? '')),
    )
    if (answersWithTags.length > 0) {
      problems.push(
        `в FAQPage ${answersWithTags.length} ответов с HTML-тегами — нужен plain text`,
      )
    }
  }

  // ── Дата актуализации: JSON-LD ↔ API ↔ sitemap ──
  // Три источника обязаны совпадать: `dateModified` в разметке, максимум
  // `updated_at` в БД и `<lastmod>` карты сайта. Раньше бейдж на странице,
  // JSON-LD и sitemap считали эту дату независимо — значения расходились.
  const services = parsed.flatMap(node => findNodesByType(node, 'Service'))
  const dateModified = isoOf(services[0]?.dateModified)

  if (!dateModified) {
    problems.push('в JSON-LD нет Service.dateModified — робот не увидит дату актуализации прайса')
  } else if (apiLatestUpdatedAt) {
    const expected = new Date(apiLatestUpdatedAt).toISOString()
    if (dateModified !== expected) {
      problems.push(
        `Service.dateModified = ${dateModified}, а максимум updated_at по данным API = ${expected}`,
      )
    }
  }

  const sitemapKey = pathOf(pageUrl)
  if (sitemap.error) {
    problems.push(`не удалось прочитать /sitemap.xml: ${sitemap.error}`)
  } else if (!sitemap.map.has(sitemapKey)) {
    problems.push(`в /sitemap.xml нет записи для ${sitemapKey}`)
  } else {
    const lastmod = sitemap.map.get(sitemapKey)
    if (!lastmod) {
      problems.push(`в /sitemap.xml у ${sitemapKey} нет <lastmod> — дата актуализации не передана`)
    } else if (dateModified && lastmod !== dateModified) {
      problems.push(`sitemap lastmod ${lastmod} ≠ JSON-LD dateModified ${dateModified}`)
    }
  }

  return {
    slug,
    problems,
    stats: {
      rows,
      apiItems,
      details,
      apiSubcategories,
      hiddenInList,
      jsonLdBlocks: blocks.length,
      jsonLdKb: Math.round(blocks.join('').length / 102.4) / 10,
      aggregateOffer: aggregateOffers[0] ?? null,
      htmlKb: Math.round(html.length / 102.4) / 10,
      htmlGzipKb: gzipKb(html),
      payloadKb: payloadKb(html),
      nodesPerRow,
      dateModified,
    },
  }
}

/**
 * Несуществующий раздел должен отдавать 404.
 *
 * До правки `/prices/<мусор>` отвечал 200 с fallback-H1 «Прайс-лист на
 * ремонтные работы в Рязани» и самореферентным canonical, то есть любое
 * количество мусорных URL было индексируемыми страницами-дублями.
 */
const MISSING_SLUG = 'price-check-not-exists'

async function checkMissingSlug() {
  const pageUrl = `${baseUrl}/prices/${MISSING_SLUG}`
  try {
    const { status } = await fetchText(pageUrl)
    return {
      status,
      problems: status === 404 ? [] : [`HTTP ${status} вместо 404 (soft-404)`],
    }
  } catch (error) {
    return { status: 0, problems: [`не удалось проверить ${pageUrl}: ${error.message}`] }
  }
}

// sitemap читаем один раз на прогон: страниц три, а карта сайта одна.
const sitemap = await readSitemapLastmod()

const [results, missing] = await Promise.all([
  Promise.all(SLUGS.map(slug => checkSlug(slug, sitemap))),
  checkMissingSlug(),
])
let failed = 0

for (const { slug, problems, stats } of results) {
  console.log(`\n=== /prices/${slug} ===`)

  if (stats) {
    console.log(
      `  HTML ${stats.htmlKb} КБ (gzip ${stats.htmlGzipKb} КБ) · payload ${stats.payloadKb} КБ` +
      ` · строк ${stats.rows}/${stats.apiItems ?? '?'}` +
      ` · <details> ${stats.details}/${stats.apiSubcategories ?? '?'}` +
      ` · элементов/строка ${stats.nodesPerRow}` +
      ` · JSON-LD ${stats.jsonLdKb} КБ (${stats.jsonLdBlocks} бл.)` +
      ` · дата ${stats.dateModified ?? '—'}`,
    )

    const offer = stats.aggregateOffer
    if (offer) {
      console.log(
        `  AggregateOffer: ${offer.lowPrice}–${offer.highPrice} ${offer.priceCurrency}` +
        ` · позиций ${offer.offerCount}`,
      )
    }
  }

  if (problems.length === 0) {
    console.log('  ✅ OK')
    continue
  }

  failed += 1
  for (const problem of problems) console.log(`  ❌ ${problem}`)
}

console.log(`\n=== /prices/${MISSING_SLUG} (несуществующий раздел) ===`)
if (missing.problems.length === 0) {
  console.log('  ✅ 404')
} else {
  failed += 1
  for (const problem of missing.problems) console.log(`  ❌ ${problem}`)
}

console.log('')
if (failed > 0) {
  console.log(`Провалено проверок: ${failed} из ${SLUGS.length + 1}`)
  process.exit(1)
}

console.log(`Все разделы в порядке (${SLUGS.length} + проверка 404)`)
process.exit(0)
