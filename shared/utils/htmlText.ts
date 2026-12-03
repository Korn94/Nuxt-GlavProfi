// shared/utils/htmlText.ts
/**
 * 🧹 HTML → plain text.
 *
 * Зачем: FAQ прайс-листа рендерится через `v-html` (в ответах допустимы ссылки
 * на соседние прайсы и `<strong>`), а тот же ответ уходит в JSON-LD
 * (`FAQPage → acceptedAnswer.text`). По правилам Schema.org это обычная строка:
 * теги в ней либо потеряются, либо попадут в индекс как разметка. Поэтому
 * перед публикацией в JSON-LD текст очищается этой функцией.
 *
 * Отличие от простого `replace(/<[^>]*>/g, ' ')`: блочные теги дают пробел,
 * а инлайновые (`<a>`, `<strong>`, `<span>`) удаляются без него — иначе
 * «<a>сантехнические работы</a>,» превратилось бы в «сантехнические работы ,».
 */

const HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  quot: '"',
  amp: '&',
  lt: '<',
  gt: '>',
  laquo: '«',
  raquo: '»',
  ndash: '–',
  mdash: '—',
}

/** Декодирует базовые именованные и числовые HTML-сущности. */
function decodeEntities(value: string): string {
  return value.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    const key = entity.toLowerCase()
    if (key.startsWith('#x')) {
      const code = Number.parseInt(key.slice(2), 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    if (key.startsWith('#')) {
      const code = Number.parseInt(key.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    return HTML_ENTITIES[key] ?? match
  })
}

/**
 * Убирает теги, декодирует сущности и схлопывает пробелы.
 *
 * ⚠️ Блочные закрывающие теги заменяются пробелом, чтобы соседние абзацы
 * не слиплись в одно слово. Инлайновые теги удаляются без пробела — иначе
 * пунктуация после ссылки («,», «.») отрывалась бы от текста.
 */
export function htmlToPlainText(value: string): string {
  return decodeEntities(
    String(value ?? '')
      .replace(/<\s*(?:br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim()
}
