// shared/utils/amountInWords.ts
/**
 * 💬 Сумма прописью (рубли + копейки) для печатной формы счёта.
 *
 * Пример: 123456.78 → «Сто двадцать три тысячи четыреста пятьдесят шесть рублей 78 копеек»
 * Без внешних зависимостей.
 */

const ONES_MASC = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']
const ONES_FEM = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']
const TEENS = [
  'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать',
  'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать',
]
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто']
const HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот']

/** [одна, две-четыре, пять+] */
type PluralForms = readonly [string, string, string]

function plural(n: number, forms: PluralForms): string {
  const mod100 = n % 100
  const mod10 = n % 10
  if (mod100 >= 11 && mod100 <= 19) return forms[2]
  if (mod10 === 1) return forms[0]
  if (mod10 >= 2 && mod10 <= 4) return forms[1]
  return forms[2]
}

/** 1..999 → массив слов */
function triadToWords(value: number, feminine = false): string[] {
  const words: string[] = []
  const n = value % 1000
  const hundreds = Math.floor(n / 100)
  const rest = n % 100

  if (hundreds > 0) words.push(HUNDREDS[hundreds] ?? '')

  if (rest >= 10 && rest <= 19) {
    words.push(TEENS[rest - 10] ?? '')
  } else {
    const tens = Math.floor(rest / 10)
    const ones = rest % 10
    if (tens > 0) words.push(TENS[tens] ?? '')
    if (ones > 0) words.push((feminine ? ONES_FEM : ONES_MASC)[ones] ?? '')
  }

  return words.filter(Boolean)
}

const THOUSAND_FORMS: PluralForms = ['тысяча', 'тысячи', 'тысяч']
const MILLION_FORMS: PluralForms = ['миллион', 'миллиона', 'миллионов']
const BILLION_FORMS: PluralForms = ['миллиард', 'миллиарда', 'миллиардов']
const RUBLE_FORMS: PluralForms = ['рубль', 'рубля', 'рублей']
const KOPECK_FORMS: PluralForms = ['копейка', 'копейки', 'копеек']

/** Целое неотрицательное число → слова (с учётом рода разрядов) */
function integerToWords(value: number): string[] {
  if (value === 0) return ['ноль']

  const groups: Array<{ count: number; words: string[]; forms: PluralForms }> = []

  const billions = Math.floor(value / 1_000_000_000)
  const millions = Math.floor((value % 1_000_000_000) / 1_000_000)
  const thousands = Math.floor((value % 1_000_000) / 1000)
  const units = value % 1000

  if (billions > 0) {
    groups.push({ count: billions, words: triadToWords(billions), forms: BILLION_FORMS })
  }
  if (millions > 0) {
    groups.push({ count: millions, words: triadToWords(millions), forms: MILLION_FORMS })
  }
  if (thousands > 0) {
    groups.push({ count: thousands, words: triadToWords(thousands, true), forms: THOUSAND_FORMS })
  }
  if (units > 0) {
    groups.push({ count: units, words: triadToWords(units), forms: ['', '', ''] })
  }

  const result: string[] = []
  for (const group of groups) {
    result.push(...group.words)
    const form = plural(group.count, group.forms)
    if (form) result.push(form)
  }
  return result
}

/**
 * Сумма прописью: «Сто двадцать три рубля 45 копеек».
 * Округление до копеек; отрицательные значения приводятся к модулю.
 */
export function amountInWords(amount: number | string): string {
  const numeric = Number(String(amount).replace(',', '.'))
  const safe = Number.isFinite(numeric) ? Math.abs(numeric) : 0

  const totalKopecks = Math.round(safe * 100)
  const rubles = Math.floor(totalKopecks / 100)
  const kopecks = totalKopecks % 100

  const words = integerToWords(rubles)
  // Форма слова «рубль» зависит от последних двух цифр
  words.push(plural(rubles, RUBLE_FORMS))
  words.push(String(kopecks).padStart(2, '0'))
  words.push(plural(kopecks, KOPECK_FORMS))

  const text = words.join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
