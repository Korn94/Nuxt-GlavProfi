// shared/utils/boardTaskDates.ts
/**
 * 📅 Даты задач досок: календарный день по МСК, проверка «начало ≤ срок»
 * и человекочитаемые подписи срока («Осталось 3 дня», «Просрочено 2 дня»).
 *
 * Зачем отдельный файл:
 * - даты задач, как и даты объектов, трактуются как календарный день по Москве
 *   (см. shared/utils/objectDates.ts): «сегодня» не должно зависеть от UTC-дня;
 * - одна и та же логика нужна форме создания (Column.vue), модалке задачи
 *   (TaskModal.vue), карточке (TaskCard.vue) и валидации на сервере
 *   (shared/types/boards.ts, server/services/boards/service.ts).
 */
import { formatMskDate, toMskDayKey } from './objectDates'

/** Текст ошибки «срок раньше начала» (используют схема, сервис и формы) */
export const BOARD_TASK_DATE_RANGE_ERROR = 'Срок не может быть раньше даты начала'

/** За сколько дней до срока задача считается «скоро» (тон `soon`) */
export const BOARD_TASK_SOON_DAYS = 3

const DAY_MS = 86_400_000

/** Форматтер частей длинной даты («пн», «12», «января», «2026») — UTC-полночь дня */
const BOARD_DAY_PARTS_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
})

/** Поля дат задачи, которых достаточно для всех подписей срока */
export interface BoardTaskDateFields {
  startDate?: string | null
  dueDate?: string | null
  completedDate?: string | null
}

/** Тон срока: как подсвечивать и что писать на карточке */
export const BOARD_TASK_DEADLINE_TONES = ['none', 'planned', 'soon', 'today', 'overdue', 'done'] as const
export type BoardTaskDeadlineTone = (typeof BOARD_TASK_DEADLINE_TONES)[number]

export interface BoardTaskDeadlineState {
  tone: BoardTaskDeadlineTone
  /** Дней до срока: < 0 — просрочка, 0 — срок сегодня, > 0 — осталось; null — срока нет */
  daysLeft: number | null
  /** Длительность периода в днях (включительно), если заданы обе даты */
  durationDays: number | null
  /** Короткая подпись для карточки: «Осталось 3 дня» / «Просрочено 2 дня» / «Срок сегодня» */
  label: string
  /** Подробный текст для подсказки (title) */
  tooltip: string
}

// ============================================
// 🧰 ДЕНЬ КАЛЕНДАРЯ
// ============================================

/**
 * Допустимые формы входа даты задачи:
 * 'YYYY-MM-DD', 'YYYY-MM-DD HH:MM[:SS]' (DATETIME из БД), ISO с зоной.
 * Всё остальное (в т.ч. '12.01.2026' — V8 прочитает его как 1 декабря!) → ''.
 */
const BOARD_DAY_INPUT_RE =
  /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/

/** Явный часовой пояс в строке (Z / ±HH:MM) */
const BOARD_DAY_ZONE_RE = /(?:Z|[+-]\d{2}:\d{2})$/

/**
 * Значение даты → календарный день по МСК: 'YYYY-MM-DD'.
 * Пусто/мусор → '' (в отличие от `toMskDayKey` контракт «строка, а не ''»).
 * Строгая: чужие форматы и несуществующие даты ('2026-02-30') отклоняются.
 */
export function normalizeBoardDayKey(value: unknown): string {
  if (value instanceof Date) return toMskDayKey(value)
  if (value === null || value === undefined) return ''
  const raw = String(value).trim()
  if (!raw || !BOARD_DAY_INPUT_RE.test(raw)) return ''
  const day = toMskDayKey(raw)
  if (!day) return ''
  // Время без зоны — «настенное» (день или DATETIME из БД): день обязан совпасть
  // с исходным, иначе '2026-02-30' молча перекатится в март.
  if (!BOARD_DAY_ZONE_RE.test(raw) && day !== raw.slice(0, 10)) return ''
  return day
}

/** Валиден ли день 'YYYY-MM-DD' */
export function isValidBoardDayKey(value: unknown): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(normalizeBoardDayKey(value))
}

/** Сегодняшний календарный день по МСК: 'YYYY-MM-DD' */
export function todayMskDayKey(): string {
  return toMskDayKey(new Date())
}

/** Сдвиг дня на N календарных дней (арифметика в UTC — без сюрпризов с зоной) */
export function addBoardDays(dayKey: unknown, days: number): string {
  const key = normalizeBoardDayKey(dayKey)
  if (!key || !Number.isFinite(days)) return ''
  const date = new Date(`${key}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return ''
  date.setUTCDate(date.getUTCDate() + Math.trunc(days))
  return date.toISOString().slice(0, 10)
}

/** День не раньше `minDayKey` (пресет срока не может уехать раньше даты начала) */
export function clampBoardDayKey(dayKey: unknown, minDayKey: unknown): string {
  const day = normalizeBoardDayKey(dayKey)
  if (!day) return ''
  const min = normalizeBoardDayKey(minDayKey)
  return min && day < min ? min : day
}

/** Разница в календарных днях: `to − from` (null, если хотя бы одной даты нет) */
export function boardDayDiff(fromDay: unknown, toDay: unknown): number | null {
  const from = normalizeBoardDayKey(fromDay)
  const to = normalizeBoardDayKey(toDay)
  if (!from || !to) return null
  const fromTs = Date.parse(`${from}T00:00:00Z`)
  const toTs = Date.parse(`${to}T00:00:00Z`)
  if (Number.isNaN(fromTs) || Number.isNaN(toTs)) return null
  return Math.round((toTs - fromTs) / DAY_MS)
}

// ============================================
// 🔤 ПОДПИСИ
// ============================================

/** Склонение слова «день»: 1 день / 2 дня / 5 дней */
export function pluralDays(days: number): string {
  const abs = Math.abs(Math.trunc(days))
  const mod10 = abs % 10
  const mod100 = abs % 100
  if (mod10 === 1 && mod100 !== 11) return 'день'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня'
  return 'дней'
}

/** «3 дня» / «12 дней» (модуль числа — для «просрочено на 2 дня») */
export function formatDaysCount(days: number): string {
  const abs = Math.abs(Math.trunc(days))
  return `${abs} ${pluralDays(abs)}`
}

/** '2026-01-12' → '12.01.2026' (пусто → '') */
export function formatBoardDay(value: unknown): string {
  return formatMskDate(value, '')
}

/** '2026-01-12' → '12.01' в текущем году, '12.01.2027' — в другом (пусто → '') */
export function formatBoardDayShort(value: unknown, todayDayKey: string = todayMskDayKey()): string {
  const key = normalizeBoardDayKey(value)
  if (!key) return ''
  const today = normalizeBoardDayKey(todayDayKey) || todayMskDayKey()
  const [year, month, day] = key.split('-')
  if (!year || !month || !day) return key
  return today.slice(0, 4) === year ? `${day}.${month}` : `${day}.${month}.${year}`
}

/** '2026-01-12' → 'Пн, 12 января 2026' (пусто → '') */
export function formatBoardDayLong(value: unknown): string {
  const key = normalizeBoardDayKey(value)
  if (!key) return ''
  const date = new Date(`${key}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return formatBoardDay(key)
  const parts = BOARD_DAY_PARTS_FORMATTER.formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find(part => part.type === type)?.value ?? ''
  const weekday = pick('weekday')
  const label = `${pick('day')} ${pick('month')} ${pick('year')}`.trim()
  return weekday ? `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${label}` : label
}

// ============================================
// ✅ ПРОВЕРКА «НАЧАЛО ≤ СРОК»
// ============================================

/**
 * Ошибка диапазона дат задачи: срок не может быть раньше даты начала.
 * Нет ошибки (одна из дат не задана или `due >= start`) → null.
 */
export function getBoardTaskDateError(startDate: unknown, dueDate: unknown): string | null {
  const start = normalizeBoardDayKey(startDate)
  const due = normalizeBoardDayKey(dueDate)
  if (!start || !due) return null
  return due < start ? BOARD_TASK_DATE_RANGE_ERROR : null
}

// ============================================
// 🏷️ СОСТОЯНИЕ СРОКА
// ============================================

/** «в срок» / «с опозданием на 2 дня» / «раньше срока на 3 дня» (для завершённых задач) */
export function getBoardTaskFinishText(task: BoardTaskDateFields): string {
  const completed = normalizeBoardDayKey(task.completedDate)
  const due = normalizeBoardDayKey(task.dueDate)
  if (!completed || !due) return ''
  const delta = boardDayDiff(due, completed) ?? 0
  if (delta > 0) return `с опозданием на ${formatDaysCount(delta)}`
  if (delta < 0) return `раньше срока на ${formatDaysCount(delta)}`
  return 'в срок'
}

/**
 * Состояние срока задачи для карточки и тултипа.
 * Порядок тонов: done → overdue → today → soon (≤3 дней) → planned → none.
 */
export function getBoardTaskDeadlineState(
  task: BoardTaskDateFields,
  todayDayKey: string = todayMskDayKey()
): BoardTaskDeadlineState {
  const today = normalizeBoardDayKey(todayDayKey) || todayMskDayKey()
  const start = normalizeBoardDayKey(task.startDate)
  const due = normalizeBoardDayKey(task.dueDate)
  const completed = normalizeBoardDayKey(task.completedDate)

  const diff = start && due ? boardDayDiff(start, due) : null
  const durationDays = diff === null ? null : diff + 1

  const tooltipParts: string[] = []
  if (start) tooltipParts.push(`Начало: ${formatBoardDayLong(start)}`)
  if (due) tooltipParts.push(`Срок: ${formatBoardDayLong(due)}`)
  if (durationDays !== null) tooltipParts.push(`Длительность: ${formatDaysCount(durationDays)}`)

  if (completed) {
    const finish = getBoardTaskFinishText(task)
    tooltipParts.push(`Завершена: ${formatBoardDayLong(completed)}${finish ? ` (${finish})` : ''}`)
    return {
      tone: 'done',
      daysLeft: null,
      durationDays,
      label: 'Завершена',
      tooltip: tooltipParts.join(' · ')
    }
  }

  if (!due) {
    return { tone: 'none', daysLeft: null, durationDays, label: '', tooltip: tooltipParts.join(' · ') }
  }

  const daysLeft = boardDayDiff(today, due) ?? 0

  if (daysLeft < 0) {
    const label = `Просрочено ${formatDaysCount(daysLeft)}`
    tooltipParts.push(label)
    return { tone: 'overdue', daysLeft, durationDays, label, tooltip: tooltipParts.join(' · ') }
  }

  if (daysLeft === 0) {
    tooltipParts.push('Срок сегодня')
    return {
      tone: 'today',
      daysLeft,
      durationDays,
      label: 'Срок сегодня',
      tooltip: tooltipParts.join(' · ')
    }
  }

  const leftText = `Осталось ${formatDaysCount(daysLeft)}`
  const soon = daysLeft <= BOARD_TASK_SOON_DAYS
  tooltipParts.push(leftText)
  return {
    tone: soon ? 'soon' : 'planned',
    daysLeft,
    durationDays,
    label: soon ? leftText : `через ${formatDaysCount(daysLeft)}`,
    tooltip: tooltipParts.join(' · ')
  }
}

/** Период задачи одной строкой: «12.01 → 20.01» / «с 12.01» / «до 20.01» / '' */
export function getBoardTaskDatesText(
  task: BoardTaskDateFields,
  todayDayKey: string = todayMskDayKey()
): string {
  const today = normalizeBoardDayKey(todayDayKey) || todayMskDayKey()
  const start = formatBoardDayShort(task.startDate, today)
  const due = formatBoardDayShort(task.dueDate, today)
  if (start && due) return `${start} → ${due}`
  if (start) return `с ${start}`
  if (due) return `до ${due}`
  return ''
}

/** Иконка периода: обе даты / только начало / только срок */
export function getBoardTaskDatesIcon(task: BoardTaskDateFields): string {
  const start = normalizeBoardDayKey(task.startDate)
  const due = normalizeBoardDayKey(task.dueDate)
  if (start && due) return 'mdi:calendar-range'
  if (start) return 'mdi:calendar-start'
  if (due) return 'mdi:calendar-end'
  return ''
}

/**
 * Сводка периода для модалки задачи:
 * «Длительность: 9 дней · Осталось 8 дней» / «Длительность: 9 дней · Завершена 15.01.2026 (в срок)».
 */
export function getBoardTaskRangeSummary(
  task: BoardTaskDateFields,
  todayDayKey: string = todayMskDayKey()
): string {
  const today = normalizeBoardDayKey(todayDayKey) || todayMskDayKey()
  const start = normalizeBoardDayKey(task.startDate)
  const due = normalizeBoardDayKey(task.dueDate)
  const completed = normalizeBoardDayKey(task.completedDate)
  const state = getBoardTaskDeadlineState(task, today)

  const parts: string[] = []
  if (state.durationDays !== null) parts.push(`Длительность: ${formatDaysCount(state.durationDays)}`)

  if (completed) {
    const finish = getBoardTaskFinishText(task)
    parts.push(`Завершена ${formatBoardDay(completed)}${finish ? ` (${finish})` : ''}`)
  } else if (state.label) {
    const text =
      state.tone === 'planned' ? `Осталось ${formatDaysCount(state.daysLeft ?? 0)}` : state.label
    parts.push(text)
  } else if (start && !due) {
    parts.push('Срок не задан')
  }

  return parts.join(' · ')
}

// ============================================
// ⚡ ПРЕСЕТЫ СРОКА
// ============================================

export interface BoardTaskDuePreset {
  key: string
  label: string
  /** Сдвиг от сегодняшнего дня в календарных днях */
  days: number
}

/** Быстрые пресеты срока (дни от сегодняшнего дня) */
export const BOARD_TASK_DUE_PRESETS: BoardTaskDuePreset[] = [
  { key: 'today', label: 'Сегодня', days: 0 },
  { key: 'tomorrow', label: 'Завтра', days: 1 },
  { key: 'week', label: '+7 дн.', days: 7 },
  { key: 'month', label: '+30 дн.', days: 30 }
]

/**
 * День срока по пресету: сегодня + N дней, но не раньше даты начала
 * (чтобы пресет никогда не создавал невалидную пару дат).
 */
export function getBoardTaskDuePresetDay(
  days: number,
  startDate: unknown,
  todayDayKey: string = todayMskDayKey()
): string {
  const today = normalizeBoardDayKey(todayDayKey) || todayMskDayKey()
  return clampBoardDayKey(addBoardDays(today, days), startDate)
}
