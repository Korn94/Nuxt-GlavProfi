// server/services/yandexWebmaster/parser.ts
/**
 * 📄 Разбор файла расширенной выгрузки.
 *
 * ⚠️ В документации Яндекса формат файла не описан (есть только колонки: дата, хост,
 * URL, запрос, регион, клики, показы, позиция), поэтому парсер терпимый:
 *  - gzip распаковывается автоматически;
 *  - JSON (массив / { rows|data|items } / JSON Lines) и CSV/TSV (разделитель определяется);
 *  - колонки ищутся по заголовку (рус./англ. синонимы), без заголовка — порядок из доки:
 *    дата, хост, URL, запрос, регион, клики, показы, позиция.
 * Если формат окажется другим — выбросится ExportParseError с началом файла в тексте.
 */
import { gunzipSync } from 'node:zlib'

export interface ParsedExportRow {
  /** 'YYYY-MM-DD' или null, если дату распознать не удалось */
  date: string | null
  query: string
  region: string
  clicks: number
  impressions: number
  position: number
}

export class ExportParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExportParseError'
  }
}

type Field = 'date' | 'url' | 'query' | 'region' | 'clicks' | 'impressions' | 'position'

const ALIASES: Record<Field, string[]> = {
  date: ['date', 'day', 'дата'],
  url: ['url', 'path', 'page', 'адрес', 'страница'],
  query: ['query', 'search_query', 'searchquery', 'query_text', 'text', 'запрос', 'поисковый запрос'],
  region: ['region', 'region_id', 'regionid', 'region_name', 'регион'],
  clicks: ['clicks', 'click', 'клики', 'кликов'],
  impressions: ['impressions', 'impression', 'shows', 'показы', 'показов'],
  position: ['position', 'avg_position', 'avg_show_position', 'average_position', 'позиция', 'средняя позиция'],
}

/** Порядок колонок по документации, если заголовка в файле нет */
const POSITIONAL_ORDER: Array<Field | 'host'> = [
  'date', 'host', 'url', 'query', 'region', 'clicks', 'impressions', 'position',
]

const KNOWN_HEADERS = new Set(Object.values(ALIASES).flat())

function normalizeKey(key: string): string {
  return key.trim().toLowerCase().replace(/^["']|["']$/g, '')
}

function findField(key: string): Field | null {
  const normalized = normalizeKey(key)
  for (const field of Object.keys(ALIASES) as Field[]) {
    if (ALIASES[field].includes(normalized)) return field
  }
  return null
}

export function normalizeDate(raw: unknown): string | null {
  const value = String(raw ?? '').trim()
  let match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) return `${match[1]}-${match[2]}-${match[3]}`
  match = value.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
  if (match) return `${match[3]}-${match[2]}-${match[1]}`
  return null
}

function toNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0
  const value = Number(String(raw ?? '').trim().replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(value) ? value : 0
}

/** Разбор CSV/TSV с кавычками (RFC 4180) */
function splitDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      cell = ''
      if (row.some(item => item.trim() !== '')) rows.push(row)
      row = []
    } else {
      cell += char
    }
  }

  row.push(cell)
  if (row.some(item => item.trim() !== '')) rows.push(row)
  return rows
}

function detectDelimiter(firstLine: string): string {
  const candidates = ['\t', ';', ',', '|']
  let best = ','
  let bestCount = 0
  for (const candidate of candidates) {
    const count = firstLine.split(candidate).length - 1
    if (count > bestCount) {
      best = candidate
      bestCount = count
    }
  }
  return best
}

function fromObject(item: Record<string, unknown>): ParsedExportRow | null {
  const values: Partial<Record<Field, unknown>> = {}
  for (const [key, value] of Object.entries(item)) {
    const field = findField(key)
    if (field && values[field] === undefined) values[field] = value
  }
  if (values.query === undefined) return null

  return {
    date: normalizeDate(values.date),
    query: String(values.query ?? '').trim(),
    region: String(values.region ?? '').trim(),
    clicks: Math.round(toNumber(values.clicks)),
    impressions: Math.round(toNumber(values.impressions)),
    position: toNumber(values.position),
  }
}

function parseJson(text: string): ParsedExportRow[] {
  let items: unknown[] = []
  const trimmed = text.trim()

  if (trimmed.startsWith('[')) {
    items = JSON.parse(trimmed)
  } else if (trimmed.startsWith('{') && !trimmed.includes('\n{')) {
    const parsed = JSON.parse(trimmed)
    const list = parsed?.rows ?? parsed?.data ?? parsed?.items ?? parsed?.queries ?? parsed?.result
    items = Array.isArray(list) ? list : []
  } else {
    // JSON Lines
    items = trimmed.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line))
  }

  const rows: ParsedExportRow[] = []
  for (const item of items) {
    if (item && typeof item === 'object') {
      const row = fromObject(item as Record<string, unknown>)
      if (row) rows.push(row)
    }
  }
  return rows
}

function parseDelimitedText(text: string): ParsedExportRow[] {
  const firstLine = text.split(/\r?\n/, 1)[0] || ''
  const delimiter = detectDelimiter(firstLine)
  const table = splitDelimited(text, delimiter)
  if (!table.length) return []

  const headerCells = table[0]!.map(normalizeKey)
  const hasHeader = headerCells.some(cell => KNOWN_HEADERS.has(cell))

  const columns: Partial<Record<Field, number>> = {}
  let body = table

  if (hasHeader) {
    headerCells.forEach((cell, index) => {
      const field = findField(cell)
      if (field && columns[field] === undefined) columns[field] = index
    })
    body = table.slice(1)
    if (columns.query === undefined) {
      throw new ExportParseError(`В файле нет колонки запроса. Заголовок: ${firstLine.slice(0, 200)}`)
    }
  } else {
    POSITIONAL_ORDER.forEach((name, index) => {
      if (name !== 'host') columns[name] = index
    })
    if ((table[0]?.length ?? 0) < POSITIONAL_ORDER.length) {
      throw new ExportParseError(`Неизвестный формат файла выгрузки. Начало: ${firstLine.slice(0, 200)}`)
    }
  }

  const cell = (row: string[], field: Field): string => {
    const index = columns[field]
    return index === undefined ? '' : (row[index] ?? '')
  }

  return body.map(row => ({
    date: normalizeDate(cell(row, 'date')),
    query: cell(row, 'query').trim(),
    region: cell(row, 'region').trim(),
    clicks: Math.round(toNumber(cell(row, 'clicks'))),
    impressions: Math.round(toNumber(cell(row, 'impressions'))),
    position: toNumber(cell(row, 'position')),
  }))
}

/** Разобрать скачанный отчёт. Пустой файл = страница без запросов (не ошибка). */
export function parseExport(buffer: Buffer): ParsedExportRow[] {
  let data = buffer

  if (data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b) {
    data = gunzipSync(data)
  }
  if (data.length >= 2 && data[0] === 0x50 && data[1] === 0x4b) {
    throw new ExportParseError('Яндекс отдал архив/xlsx — такой формат не поддерживается')
  }

  const text = data.toString('utf8').replace(/^\uFEFF/, '').trim()
  if (!text) return []

  try {
    const rows = text.startsWith('[') || text.startsWith('{') ? parseJson(text) : parseDelimitedText(text)
    return rows.filter(row => row.query !== '')
  } catch (error) {
    if (error instanceof ExportParseError) throw error
    throw new ExportParseError(
      `Не удалось разобрать файл выгрузки: ${(error as Error).message}. Начало: ${text.slice(0, 150)}`
    )
  }
}

