// scripts/subset-fonts.mjs
/**
 * ✂️ Сабсеттинг шрифтов Rubik / Comfortaa (woff2).
 *
 * Зачем: полные файлы Google Fonts — по ~63 КБ на каждое начертание Rubik
 * (5 начертаний = 327 КБ) и ~39 КБ на Comfortaa. Для русского сайта реально
 * нужны только кириллица, латиница, цифры и типографика — это ~12–15 КБ на
 * начертание. На медленном мобильном канале разница в 250–300 КБ напрямую
 * уходит в LCP: заголовок H1 набран Rubik-Bold, и браузер не считает текст
 * отрисованным, пока не приедет его шрифт (в симуляции PageSpeed это давало
 * 10+ секунд «element render delay» на /prices/otdelochnye-raboty).
 *
 * Набор символов = базовые диапазоны (кириллица, латиница, цифры, «₽», «№»,
 * тире/кавычки) + все не-ASCII символы, которые реально встречаются в
 * исходниках проекта. Так гарантированно не теряются «ё», «—», «₽/м²» и т.п.
 *
 * Запуск:  node scripts/subset-fonts.mjs
 * Источники: public/fonts/{rubik,comfortaa}/*.woff2 (полные файлы, НЕ меняются)
 * Результат: public/fonts/rubik-subset/*.woff2, public/fonts/comfortaa-subset/*.woff2
 * Отчёт о размерах печатается в консоль.
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import subsetFont from 'subset-font'
import wawoff2 from 'wawoff2'

const ROOT = process.cwd()

/** Каталоги с текстом сайта — из них собираем «реально используемые» символы. */
const SCAN_DIRS = ['app', 'shared', 'stores', 'server']
const SCAN_EXT = new Set(['.vue', '.ts', '.js', '.mjs', '.json', '.scss', '.css', '.md'])

/**
 * Базовые диапазоны: даже если символ ещё не встречается в текстах (например,
 * придёт из БД — «₽» в новой цене), он должен быть в шрифте.
 */
const BASE_RANGES = [
  [0x0020, 0x007e], // ASCII: цифры, латиница, базовая пунктуация
  [0x00a0, 0x00a0], // NBSP
  [0x00a9, 0x00a9], // ©
  [0x00ab, 0x00bb], // « » (и ® между ними)
  [0x00b0, 0x00b0], // °
  [0x00b2, 0x00b3], // ² ³ («м²»)
  [0x00b7, 0x00b7], // ·
  [0x00d7, 0x00d7], // ×
  [0x0301, 0x0301], // комбинируемый акут
  [0x0400, 0x045f], // Кириллица (включая Ё/ё)
  [0x0490, 0x0491], // Ґ/ґ
  [0x04b0, 0x04b1], // Ұ/ұ
  [0x2010, 0x2027], // тире, кавычки, многоточие, bullet
  [0x2030, 0x203a], // ‰, ‹, ›
  [0x2044, 0x2044], // ⁄
  [0x20ac, 0x20ac], // €
  [0x20bd, 0x20bd], // ₽
  [0x2116, 0x2116], // №
  [0x2122, 0x2122], // ™
  [0x2190, 0x2193], // стрелки
  [0x2212, 0x2212], // −
  [0x2215, 0x2215], // ∕
  [0x2264, 0x2265], // ≤ ≥
]

/** Начертания, которые сабсеттим из полных файлов `public/fonts/**`. */
const SUBSET_FONTS = [
  ['fonts/rubik/Rubik-Regular.woff2', 'fonts/rubik-subset/Rubik-400.woff2'],
  ['fonts/rubik/Rubik-Medium.woff2', 'fonts/rubik-subset/Rubik-500.woff2'],
  ['fonts/rubik/Rubik-SemiBold.woff2', 'fonts/rubik-subset/Rubik-600.woff2'],
  ['fonts/rubik/Rubik-Bold.woff2', 'fonts/rubik-subset/Rubik-700.woff2'],
  ['fonts/comfortaa/Comfortaa-Regular.woff2', 'fonts/comfortaa-subset/Comfortaa-400.woff2'],
  ['fonts/comfortaa/Comfortaa-Bold.woff2', 'fonts/comfortaa-subset/Comfortaa-700.woff2'],
]

/**
 * Rubik 300 (используется только в `.works` на страницах кейсов).
 *
 * ⚠️ Полный `public/fonts/rubik/Rubik-Light.woff2` повреждён: harfbuzz падает
 * с «hb_subset_or_fail returned zero» даже на минимальном наборе символов.
 * Поэтому берём уже готовые сабсеты @fontsource и раскладываем их по
 * `unicode-range` — браузер скачает только те, что реально нужны странице.
 *
 * Comfortaa 300 в проекте не используется (нет ни одного `font-weight: 300`
 * в элементах с этим семейством) — начертание не генерируем вовсе.
 */
const COPIED_SUBSETS = [
  ['@fontsource/rubik/files/rubik-cyrillic-300-normal.woff2', 'fonts/rubik-subset/Rubik-300-cyrillic.woff2'],
  ['@fontsource/rubik/files/rubik-cyrillic-ext-300-normal.woff2', 'fonts/rubik-subset/Rubik-300-cyrillic-ext.woff2'],
  ['@fontsource/rubik/files/rubik-latin-300-normal.woff2', 'fonts/rubik-subset/Rubik-300-latin.woff2'],
  ['@fontsource/rubik/files/rubik-latin-ext-300-normal.woff2', 'fonts/rubik-subset/Rubik-300-latin-ext.woff2'],
]

const toKb = (bytes) => (bytes / 1024).toFixed(1) + ' КБ'

async function collectSourceFiles(dir, acc = []) {
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return acc
  }

  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.nuxt' || entry.name === '.output') {
      continue
    }
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await collectSourceFiles(full, acc)
    } else if (SCAN_EXT.has(path.extname(entry.name).toLowerCase())) {
      acc.push(full)
    }
  }

  return acc
}

/**
 * Набор символов для сабсета.
 * Верхняя граница 0x2FFF отсекает эмодзи и CJK: они не входят в Rubik/Comfortaa,
 * и держать их в наборе бессмысленно (только раздувает список).
 */
async function buildCharset() {
  const chars = new Set()

  for (const [from, to] of BASE_RANGES) {
    for (let code = from; code <= to; code += 1) chars.add(String.fromCodePoint(code))
  }

  const files = []
  for (const dir of SCAN_DIRS) {
    await collectSourceFiles(path.join(ROOT, dir), files)
  }

  for (const file of files) {
    const text = await fs.readFile(file, 'utf8')
    for (const char of text) {
      const code = char.codePointAt(0)
      if (code > 0x7f && code < 0x3000) chars.add(char)
    }
  }

  return [...chars].join('')
}

async function main() {
  const text = await buildCharset()
  console.log(`🔤 Символов в сабсете: ${[...text].length}`)

  let totalBefore = 0
  let totalAfter = 0

  for (const [source, target] of SUBSET_FONTS) {
    const sourcePath = path.join(ROOT, 'public', source)
    const targetPath = path.join(ROOT, 'public', target)

    let buffer
    try {
      buffer = await fs.readFile(sourcePath)
    } catch {
      console.warn(`⚠️  Нет исходника: public/${source} — пропускаю`)
      continue
    }

    /**
     * ⚠️ HarfBuzz (внутри subset-font) не читает woff2 напрямую: передача
     * сжатого буфера падает с «hb_subset_or_fail returned zero».
     * Поэтому сначала разжимаем woff2 → sfnt (wawoff2), затем сабсеттим,
     * а на выходе снова просим woff2.
     */
    const sfnt = Buffer.from(await wawoff2.decompress(buffer))
    const subset = await subsetFont(sfnt, text, { targetFormat: 'woff2' })

    await fs.mkdir(path.dirname(targetPath), { recursive: true })
    await fs.writeFile(targetPath, subset)

    totalBefore += buffer.length
    totalAfter += subset.length

    const saved = (100 - (subset.length / buffer.length) * 100).toFixed(0)
    console.log(
      `  ${source} → ${target}: ${toKb(buffer.length)} → ${toKb(subset.length)} (−${saved}%)`,
    )
  }

  for (const [source, target] of COPIED_SUBSETS) {
    const sourcePath = path.join(ROOT, 'node_modules', source)
    const targetPath = path.join(ROOT, 'public', target)

    let buffer
    try {
      buffer = await fs.readFile(sourcePath)
    } catch {
      console.warn(`⚠️  Нет исходника: node_modules/${source} — пропускаю`)
      continue
    }

    await fs.mkdir(path.dirname(targetPath), { recursive: true })
    await fs.writeFile(targetPath, buffer)

    totalBefore += buffer.length
    totalAfter += buffer.length

    console.log(`  ${source} → ${target}: ${toKb(buffer.length)} (готовый сабсет)`)
  }

  console.log(
    `\n✅ Итого: ${toKb(totalBefore)} → ${toKb(totalAfter)} (−${(100 - (totalAfter / totalBefore) * 100).toFixed(0)}%)`,
  )
}

await main()
