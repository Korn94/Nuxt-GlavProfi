// shared/utils/priceFormat.ts
/**
 * 💰 Единое форматирование цен прайс-листа.
 *
 * Зачем отдельный модуль: одна и та же позиция показывалась по-разному в трёх местах:
 *   • HTML страницы `/prices/<slug>` — `Math.round(price) + ' ₽' + unit`
 *     → «0 ₽ входит в стоимость», «5000 ₽ от / шт», «180 ₽ м² +»;
 *   • markdown-версия `/prices/<slug>.md` и `/llms-full.txt` — через formatPrice()
 *     → «включено в стоимость», «от 5 000 ₽/шт», «180 ₽/м² +»;
 *   • JSON-LD — сырое число и unit как есть.
 * Робот и человек видели разный текст об одной и той же цене. Теперь источник один.
 *
 * ⚠️ Реальные значения `price_items.unit` из боевой БД (сверено с прод-API):
 *   м² · м.п. · шт · система · узел · контур · комплект · линия · точка · зона ·
 *   объект · щит · выезд · стояк · шкаф · сторона · м.п. реза
 *   + суффикс доплаты: «м² +», «м.п. +», «п.м +»
 *   + префикс «от»: «от», «от / шт», «от / узел», «от / система», «от / объект», «от / шкаф»
 *   + текстовые подписи вместо единицы: «бесплатно», «входит в стоимость»,
 *     «входит в стоимость укладки»
 *
 * Модуль чистый (без DOM, Nuxt и БД), поэтому используется и в app/, и в server/.
 */

/**
 * Единицы измерения, по которым цена имеет физический смысл.
 * Если единицы нет в списке — это не единица, а текстовая подпись из БД
 * («бесплатно», «входит в стоимость укладки»), и её нужно показывать как есть.
 */
export const PRICE_MEASURE_UNITS: ReadonlySet<string> = new Set([
  'м²',
  'м2',
  'м.п.',
  'м.п',
  'п.м.',
  'п.м',
  'м.п. реза',
  'шт',
  'комплект',
  'узел',
  'контур',
  'система',
  'линия',
  'точка',
  'зона',
  'объект',
  'щит',
  'выезд',
  'стояк',
  'шкаф',
  'сторона',
])

/** Подпись вместо цены, когда позиция не оплачивается отдельно. */
export const PRICE_INCLUDED_LABEL = 'включено в стоимость'
/** Подпись, когда цены нет вовсе. */
export const PRICE_ON_REQUEST_LABEL = 'по запросу'

/**
 * Префикс минимальной цены «от», который в БД лежит в поле unit
 * («от», «от / шт», «от / узел»).
 *
 * ⚠️ Именно lookahead, а НЕ `\b`: в JavaScript граница слова `\b` опирается на
 * ASCII-`\w`, поэтому для кириллицы после «т» границы нет —
 * `/^от\b/` не срабатывает ни на «от», ни на «от / шт». С этой ошибкой цены
 * вида «от 5 000 ₽» никогда не распознавались и выводились как
 * «5 000 ₽/от / шт» (и на странице, и в .md, и в llms.txt).
 */
const FROM_PREFIX_RE = /^от(?=$|[\s/])/iu

/** Склеивает повторные пробелы и обрезает края: в БД встречается «контур  ». */
function normalizeUnit(unit: string | null | undefined): string {
  return String(unit ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * Целое число с разделителем тысяч: 12500 → «12 500».
 * Обычный пробел (не неразрывный) — так одинаково читаемо и в HTML, и в plain text.
 */
export function formatMoney(value: string | number): string {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '0'
  return String(Math.round(numeric)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

/**
 * Приводит строку из БД к чистой единице измерения.
 *
 * «от / шт» → «шт» · «м² +» → «м²» · «м.п. реза» → «м.п. реза» ·
 * «бесплатно» → null · «от» → null (единица не указана).
 *
 * `null` означает «это не измеримая единица»: либо текстовая подпись,
 * либо цена «от» без указания, за что именно.
 */
export function measureUnitOf(unit: string | null | undefined): string | null {
  let value = normalizeUnit(unit).toLowerCase()
  if (!value) return null

  // Префикс минимальной цены: «от», «от / шт»
  value = value.replace(FROM_PREFIX_RE, '').trim()
  // Разделитель, который в БД пишут перед единицей: «/ шт»
  value = value.replace(/^\/\s*/, '').trim()
  // Суффикс доплаты к базовой цене: «м² +»
  value = value.replace(/\+\s*$/, '').trim()

  return PRICE_MEASURE_UNITS.has(value) ? value : null
}

/** Есть ли у цены измеримая единица (можно ли сравнивать её с другими). */
export function isMeasuredUnit(unit: string | null | undefined): boolean {
  return measureUnitOf(unit) !== null
}

/** Цена — доплата к базовой («м² +», «м.п. +»), а не самостоятельная стоимость. */
export function isSurchargeUnit(unit: string | null | undefined): boolean {
  return normalizeUnit(unit).includes('+')
}


/**
 * Разобранная цена для вёрстки: числовая часть отдельно, единица отдельно
 * (в макете число крупнее, единица — серым).
 */
export interface PriceParts {
  /** «12 500 ₽» · «от 30 000 ₽» · null, если цены нет (бесплатно / включено) */
  amount: string | null
  /** «/м²» · «/м² +» · «/шт» · «бесплатно» · «включено в стоимость» */
  unit: string
}

/**
 * Цена + единица из БД → части для вёрстки.
 *
 * Примеры на реальных данных (прод-API):
 *   4500 + «м²»                     → { amount: '4 500 ₽',  unit: '/м²' }
 *   30000 + «от»                    → { amount: 'от 30 000 ₽', unit: '' }
 *   5000 + «от / шт»                → { amount: 'от 5 000 ₽', unit: '/шт' }
 *   180 + «м² +»                    → { amount: '180 ₽', unit: '/м² +' }
 *   0 + «бесплатно»                 → { amount: null, unit: 'бесплатно' }
 *   0 + «входит в стоимость укладки»→ { amount: null, unit: 'входит в стоимость укладки' }
 *   0 + «входит в стоимость»        → { amount: null, unit: 'входит в стоимость' }
 *   0 + «м²»                        → { amount: null, unit: 'включено в стоимость' }
 */
export function formatPriceParts(
  price: string | number,
  unit: string | null | undefined,
): PriceParts {
  const rawUnit = normalizeUnit(unit)
  const numeric = Number(price)

  // Нулевая или нечисловая цена — это не «0 ₽», а подпись из БД.
  // Раньше на странице так и рисовалось: «0 ₽ входит в стоимость».
  if (!Number.isFinite(numeric) || numeric <= 0) {
    if (!rawUnit) return { amount: null, unit: PRICE_ON_REQUEST_LABEL }
    // «бесплатно», «входит в стоимость укладки» — осмысленный текст, отдаём как есть
    if (!isMeasuredUnit(rawUnit)) return { amount: null, unit: rawUnit }
    // Единица есть, цены нет — позиция входит в стоимость другой работы
    return { amount: null, unit: PRICE_INCLUDED_LABEL }
  }

  let rest = rawUnit
  let fromPrefix = ''

  // Минимальная цена: «от» ставится ПЕРЕД числом. В БД он лежит в unit и раньше
  // попадал в конец строки: «30000 ₽ от».
  if (FROM_PREFIX_RE.test(rest)) {
    fromPrefix = 'от '
    // trim() обязателен до снятия «/»: в БД встречается «от / шт»
    rest = rest.replace(FROM_PREFIX_RE, '').trim()
  }
  rest = rest.replace(/^\/\s*/, '').trim()

  return {
    amount: `${fromPrefix}${formatMoney(numeric)} ₽`,
    unit: rest ? `/${rest}` : '',
  }
}

/**
 * Цена одной строкой — для markdown, llms-файлов и любых текстовых представлений.
 *
 *   4500 + «м²»      → «4 500 ₽/м²»
 *   5000 + «от / шт» → «от 5 000 ₽/шт»
 *   0 + «м²»         → «включено в стоимость»
 */
export function formatPrice(price: string | number, unit: string | null | undefined): string {
  const { amount, unit: unitLabel } = formatPriceParts(price, unit)
  return `${amount ?? ''}${unitLabel}`
}

/**
 * Годится ли позиция для машинной сводки цен (Schema.org AggregateOffer):
 * цена положительная и это НЕ доплата «+» к базовой цене.
 *
 * Измеримая единица здесь больше не требуется. Раньше диапазон строился только
 * по самой массовой единице («м²» для отделочных), из-за чего highPrice терял
 * дорогие позиции с единицей «узел»/«от» (4 500 вместо 30 000), а offerCount
 * при этом считался по всем ненулевым позициям — одна сводка описывала два
 * разных набора. Теперь набор один, а единицы в разметку не публикуются
 * (`unitText`/`priceSpecification` в AggregateOffer не выводятся — единицы
 * смешанные).
 */
export function isStandalonePricedPosition(
  price: string | number,
  unit: string | null | undefined,
): boolean {
  const numeric = Number(price)
  if (!Number.isFinite(numeric) || numeric <= 0) return false
  return !isSurchargeUnit(unit)
}
