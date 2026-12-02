// server/utils/llmsContent.ts
/**
 * 🧠 Кэшируемый снимок LLM-документации (/llms.txt и /llms-full.txt).
 *
 * Схема:
 *  - шаблоны лежат в server/assets/llms/*.txt (доступны как assets:server);
 *  - блок цен между маркерами PRICE:START/PRICE:END собирается из БД
 *    (server/utils/llmsPrice.ts);
 *  - готовый результат кэшируется в памяти Nitro на 5 минут (SWR до часа),
 *    поэтому правки цен в кабинете попадают в файлы без пересборки и деплоя.
 *
 * Используется роутами server/routes/llms.txt.ts и llms-full.txt.ts.
 * Принудительное обновление (мимо кэша): /llms.txt?refresh=1
 *
 * ⏱️ Холодный старт (после деплоя / `pm2 reload`) раньше ждал БД прямо в
 * запросе, а Lighthouse/PageSpeed скачивает `/llms.txt` с таймаутом 2 с
 * (`core/gather/fetcher.js` → `fetchResource`) — при медленном MySQL это давало
 * «Timed out fetching resource». Теперь запрос ждёт сборку не дольше
 * COLD_START_BUDGET_MS, иначе получает валидный документ без блока цен, а
 * сборка с ценами прогревается в фоне (server/plugins/llms-warmup.ts).
 */
import {
  applyPriceBlock,
  formatMoscowDateTime,
  loadPriceData,
  renderPriceFull,
  renderPriceSummary
} from './llmsPrice'
import { premisesPriceBlock, requisitesBlock } from './llmsMarkdown'

const TEMPLATE_LLMS = 'llms/llms.txt'
const TEMPLATE_LLMS_FULL = 'llms/llms-full.txt'

/** Маркеры, вместо которых в шаблоны подставляются данные из кода/БД. */
const REQUISITES_MARKER = '<!-- REQUISITES -->'
const PREMISES_MARKER = '<!-- PREMISES -->'

/** Сколько секунд держать снимок в памяти Nitro до фонового обновления. */
const CONTENT_MAX_AGE_SECONDS = 300
/** Сколько ещё отдавать прошлый снимок, если обновление упало. */
const CONTENT_STALE_MAX_AGE_SECONDS = 3600

/**
 * ⏱️ Сколько ждать холодную сборку из БД, прежде чем отдать документ без цен.
 *
 * Lighthouse/PageSpeed скачивает llms.txt с жёстким таймаутом 2000 мс
 * (`core/gather/fetcher.js` → `fetchResource`), поэтому бюджет берём с запасом:
 * сеть и чтение потока тоже занимают время.
 */
const COLD_START_BUDGET_MS = 1200

export interface LlmsContent {
  llmsTxt: string
  llmsFull: string
  /** ISO-время генерации снимка (идёт в заголовок X-LLMS-Generated). */
  generatedAt: string
  /** «23.11.2026, 16:05 (МСК)» — для текста документа. */
  generatedAtLabel: string
  /** ISO-время сборки сайта (nuxt.config → runtimeConfig.buildTime). */
  buildTime: string | null
  /** «23.11.2026, 15:58 (МСК)». */
  buildTimeLabel: string | null
  /** «16.10.2026 08:10» — последнее изменение цен в БД. */
  priceUpdatedAt: string | null
}

/** Мета снимка, не зависящая от БД: адрес сайта, даты генерации и сборки. */
interface LlmsMeta {
  siteUrl: string
  generatedAt: string
  generatedAtLabel: string
  buildTime: string | null
  buildTimeLabel: string | null
}

async function readTemplate(key: string): Promise<string> {
  const template = await useStorage('assets:server').getItem<string>(key)

  if (!template) {
    throw new Error(`[llms] Шаблон не найден: assets:server:${key}`)
  }

  return template
}

/** Короткий ответ, если БД недоступна на холодном старте (без 500 для агентов). */
function buildFallbackBlock(siteUrl: string): string {
  return [
    '### Прайс временно недоступен',
    '',
    '> Не удалось загрузить цены из базы данных. Актуальные прайс-листы — на сайте:',
    `> - ${siteUrl}/prices/otdelochnye-raboty`,
    `> - ${siteUrl}/prices/plumbing`,
    `> - ${siteUrl}/prices/electricity`,
    '',
    '> Стоимость уточняйте по телефону +7 (910) 909-69-47.'
  ].join('\r\n')
}

/**
 * Подставляет в шаблон генерируемые блоки: цены прайса, цены по типам
 * помещений и реквизиты. Маркеры остаются только в `server/assets/llms/*.txt`.
 */
function composeDocument(template: string, priceBlock: string): string {
  const withPrice = applyPriceBlock(template, priceBlock)

  return withPrice
    // Цены «от … ₽/м²» по типам помещений — из premisesCatalog (не из шаблона)
    .replace(PREMISES_MARKER, premisesPriceBlock().join('\r\n'))
    // Реквизиты — из shared/constants/company.ts (единый источник с JSON-LD и .md)
    .replace(REQUISITES_MARKER, requisitesBlock().join('\r\n').trim())
}

/** Мета снимка: адрес сайта и даты (без обращения к БД). */
function readMeta(): LlmsMeta {
  const config = useRuntimeConfig()
  const siteUrl = String(config.public.siteUrl || 'https://glavprofi.ru').replace(/\/+$/, '')

  const generatedDate = new Date()
  const generatedAt = generatedDate.toISOString()
  const generatedAtLabel = formatMoscowDateTime(generatedDate) ?? generatedAt

  const buildTime = typeof config.buildTime === 'string' && config.buildTime ? config.buildTime : null
  const buildTimeLabel = formatMoscowDateTime(buildTime)

  return { siteUrl, generatedAt, generatedAtLabel, buildTime, buildTimeLabel }
}

/** Шаблоны обоих документов (`assets:server` читается из памяти Nitro). */
async function readTemplates(): Promise<[string, string]> {
  return Promise.all([readTemplate(TEMPLATE_LLMS), readTemplate(TEMPLATE_LLMS_FULL)])
}

/** Снимок из готовых блоков: цены, типы помещений, реквизиты. */
function composeContent(
  meta: LlmsMeta,
  templates: [string, string],
  priceBlocks: { summary: string; full: string },
  priceUpdatedAt: string | null
): LlmsContent {
  return {
    llmsTxt: composeDocument(templates[0], priceBlocks.summary),
    llmsFull: composeDocument(templates[1], priceBlocks.full),
    generatedAt: meta.generatedAt,
    generatedAtLabel: meta.generatedAtLabel,
    buildTime: meta.buildTime,
    buildTimeLabel: meta.buildTimeLabel,
    priceUpdatedAt
  }
}

/** Полная сборка без кэша — используется и кэшем, и параметром ?refresh=1. */
export async function buildLlmsContent(): Promise<LlmsContent> {
  const meta = readMeta()
  const templates = await readTemplates()

  try {
    const snapshot = await loadPriceData()
    const priceMeta = {
      siteUrl: meta.siteUrl,
      generatedAtLabel: meta.generatedAtLabel,
      buildTimeLabel: meta.buildTimeLabel,
      priceUpdatedAt: snapshot.priceUpdatedAt
    }

    return composeContent(
      meta,
      templates,
      {
        summary: renderPriceSummary(snapshot.pages, priceMeta),
        full: renderPriceFull(snapshot.pages, priceMeta)
      },
      snapshot.priceUpdatedAt
    )
  } catch (error) {
    // Битая/недоступная БД не должна отдавать агентам 500: со SWR прошлый снимок
    // продолжает отдаваться, а на холодном старте — fallback со ссылками.
    console.error('[llms] Не удалось загрузить прайс из БД:', error)
    const fallbackBlock = buildFallbackBlock(meta.siteUrl)

    return composeContent(meta, templates, { summary: fallbackBlock, full: fallbackBlock }, null)
  }
}

/**
 * 🚀 Документ без обращения к БД: шаблоны + кодовые блоки (цены по типам
 * помещений, реквизиты), блок прайса пустой. Нужен только на холодном старте,
 * когда БД не успевает ответить за COLD_START_BUDGET_MS: Lighthouse не должен
 * получить таймаут из-за медленного MySQL.
 */
async function buildLlmsContentWithoutPrices(): Promise<LlmsContent> {
  const meta = readMeta()
  const templates = await readTemplates()

  return composeContent(meta, templates, { summary: '', full: '' }, null)
}

/**
 * Кэш на 5 минут + SWR до часа: цены из БД не читаются на каждый запрос,
 * но правки в прайсе попадают в llms-файлы без пересборки/деплоя.
 *
 * ⚠️ Опции вынесены в отдельную константу осознанно: mlly (сканер экспортов
 * для авто-импортов Nitro) принимает поля объектного литерала справа от `=`
 * за дополнительные экспорты файла. Из-за этого Nuxt писал
 * «Duplicated imports "getKey"» и генерировал битую запись в
 * `.nuxt/types/nitro-imports.d.ts` (ссылка на несуществующий экспорт).
 */
const llmsContentCacheOptions = {
  name: 'llms-content',
  maxAge: CONTENT_MAX_AGE_SECONDS,
  staleMaxAge: CONTENT_STALE_MAX_AGE_SECONDS,
  swr: true,
  getKey: () => 'v1'
}

export const getLlmsContent = defineCachedFunction(buildLlmsContent, llmsContentCacheOptions)

// ========================================
// 🔥 ПРОГРЕВ И БЫСТРЫЙ ОТВЕТ (таймаут Lighthouse 2 с)
// ========================================

/** Прогрет ли кэш хотя бы раз с момента старта процесса. */
let llmsWarm = false
/** Идущая сборка прогрева: параллельные запросы ждут один и тот же промис. */
let llmsWarmup: Promise<void> | null = null

/**
 * Прогрев снимка при старте Nitro (см. `server/plugins/llms-warmup.ts`).
 * Ошибки логируются внутри — прогрев не должен ронять приложение.
 */
export function warmLlmsContent(): Promise<void> {
  if (llmsWarm) return Promise.resolve()

  if (!llmsWarmup) {
    llmsWarmup = getLlmsContent()
      .then(() => { llmsWarm = true })
      .catch((error) => { console.error('[llms] Прогрев кэша не удался:', error) })
      .finally(() => { llmsWarmup = null })
  }

  return llmsWarmup
}

/** Ждёт прогрев не дольше `ms`; false — бюджет исчерпан. */
function waitForWarmup(ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const budget = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ms)
  })

  const warmed = warmLlmsContent().then(() => true)

  return Promise.race([warmed, budget]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

/**
 * 🚚 Снимок для HTTP-ответа.
 *
 * - кэш уже прогрет → обычный `getLlmsContent()`: при `swr: true` Nitro отдаёт
 *   даже просроченное значение сразу и обновляет его в фоне;
 * - холодный старт → ждём не дольше COLD_START_BUDGET_MS, иначе отдаём валидный
 *   документ без блока цен (H1 и ссылки на месте) — так ответ гарантированно
 *   укладывается в 2-секундный таймаут Lighthouse.
 */
export async function getLlmsContentForRequest(): Promise<LlmsContent> {
  if (llmsWarm) return getLlmsContent()

  const warmed = await waitForWarmup(COLD_START_BUDGET_MS)
  return warmed ? getLlmsContent() : buildLlmsContentWithoutPrices()
}

