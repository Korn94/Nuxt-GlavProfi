// shared/utils/boardLog.ts
/**
 * 🧩 Чистая логика отображения журнала досок: группировка по дням и
 * склейка серий событий (чтобы журнал не был сплошным списком).
 *
 * Используется ТОЛЬКО клиентом (данные грузятся после монтирования),
 * поэтому относительные подписи («Сегодня», «Вчера») не ломают SSR.
 * Покрыто unit-тестами: tests/board-log.test.ts.
 */
import { BOARD_LOG_RUN_WINDOW_MS } from '../constants/boardLog'
import type { BoardLogEntryDto } from '../types/boardLog'

// ============================================
// 📅 ГРУППИРОВКА ПО ДНЯМ
// ============================================

export interface BoardLogDayGroup {
  /** Ключ дня 'YYYY-MM-DD' (локальная дата браузера) */
  key: string
  /** Подпись: «Сегодня» / «Вчера» / «27 декабря, сб» */
  label: string
  items: BoardLogEntryDto[]
}

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long'
})

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' })

function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Ключ локального дня 'YYYY-MM-DD' */
function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear()
  )
}

/**
 * Подпись дня: «Сегодня» / «Вчера» / «27 декабря, сб».
 * Год добавляется, только если он не текущий («27 декабря 2025, сб»).
 */
export function formatBoardLogDayLabel(date: Date, now: Date = new Date()): string {
  if (isSameDay(date, now)) return 'Сегодня'

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (isSameDay(date, yesterday)) return 'Вчера'

  const base = DAY_LABEL_FORMATTER.format(date)
  const weekday = WEEKDAY_FORMATTER.format(date)
  const withYear = date.getFullYear() === now.getFullYear()
    ? base
    : `${base} ${date.getFullYear()}`
  return weekday ? `${withYear}, ${weekday}` : withYear
}

/**
 * Сгруппировать записи журнала по дням (порядок записей сохраняется).
 * Записи с некорректной датой попадают в группу «Без даты» (ключ 'unknown').
 */
export function groupBoardLogByDay(
  entries: BoardLogEntryDto[],
  now: Date = new Date()
): BoardLogDayGroup[] {
  const groups: BoardLogDayGroup[] = []
  const index = new Map<string, BoardLogDayGroup>()

  for (const entry of entries) {
    const date = parseDate(entry.createdAt)
    const key = date ? dayKey(date) : 'unknown'

    let group = index.get(key)
    if (!group) {
      group = {
        key,
        label: date ? formatBoardLogDayLabel(date, now) : 'Без даты',
        items: []
      }
      index.set(key, group)
      groups.push(group)
    }
    group.items.push(entry)
  }

  return groups
}

// ============================================
// 🧷 СКЛЕЙКА СЕРИЙ
// ============================================

export interface BoardLogRun {
  /** id самой свежей записи серии (ключ списка) */
  key: number
  /** Записи серии: от свежей к более ранней */
  entries: BoardLogEntryDto[]
}

/** Ключ «одной сущности»: автор + тип сущности + её id + задача */
function runIdentity(entry: BoardLogEntryDto): string {
  return [
    entry.actor?.id ?? 'none',
    entry.entity,
    entry.entityId ?? 'none',
    entry.taskId ?? 'none'
  ].join('|')
}

/**
 * Склеить серии событий: подряд идущие записи одного автора по одной и той же
 * сущности (окно — от самой свежей записи серии) объединяются в одну карточку.
 * Так «3 правки задачи за минуту» превращаются в одну карточку с тремя строками.
 *
 * Ожидается порядок от свежих к старым (как отдаёт сервер).
 */
export function collapseBoardLogRuns(
  entries: BoardLogEntryDto[],
  windowMs: number = BOARD_LOG_RUN_WINDOW_MS
): BoardLogRun[] {
  const runs: BoardLogRun[] = []
  let current: BoardLogRun | null = null
  let currentIdentity = ''
  let currentStartTs = 0

  for (const entry of entries) {
    const date = parseDate(entry.createdAt)
    const ts = date ? date.getTime() : 0
    const identity = runIdentity(entry)

    const sameRun =
      current !== null &&
      identity === currentIdentity &&
      ts > 0 &&
      currentStartTs > 0 &&
      Math.abs(currentStartTs - ts) <= windowMs

    if (sameRun && current) {
      current.entries.push(entry)
      continue
    }

    current = { key: entry.id, entries: [entry] }
    currentIdentity = identity
    currentStartTs = ts
    runs.push(current)
  }

  return runs
}
