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

async function checkSlug(slug) {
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
  try {
    const { status: apiStatus, body } = await fetchText(`${baseUrl}/api/price/list/${slug}`)
    if (apiStatus === 200) {
      const counts = readApiCounts(JSON.parse(body))
      apiItems = counts.items
      apiSubcategories = counts.subcategories
    } else {
      problems.push(`API /api/price/list/${slug} вернул HTTP ${apiStatus}`)
    }
  } catch (error) {
    problems.push(`Не удалось прочитать API: ${error.message}`)
  }

  const rows = countRows(html)
  const details = countDetails(html)
  const hiddenInList = countHiddenInPriceList(html)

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
    },
  }
}

const results = await Promise.all(SLUGS.map(checkSlug))
let failed = 0

for (const { slug, problems, stats } of results) {
  console.log(`\n=== /prices/${slug} ===`)

  if (stats) {
    console.log(
      `  HTML ${stats.htmlKb} КБ · строк ${stats.rows}/${stats.apiItems ?? '?'}` +
      ` · <details> ${stats.details}/${stats.apiSubcategories ?? '?'}` +
      ` · JSON-LD ${stats.jsonLdKb} КБ (${stats.jsonLdBlocks} бл.)`,
    )

    const offer = stats.aggregateOffer
    if (offer) {
      console.log(
        `  AggregateOffer: ${offer.lowPrice}–${offer.highPrice} ${offer.priceCurrency}` +
        ` · позиций ${offer.offerCount}` +
        ` · ${offer.priceSpecification?.unitText ?? '?'}`,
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

console.log('')
if (failed > 0) {
  console.log(`Провалено разделов: ${failed} из ${SLUGS.length}`)
  process.exit(1)
}

console.log(`Все разделы в порядке (${SLUGS.length})`)
process.exit(0)
