// server/services/boards/logDiff.ts
/**
 * 🧾 Сборка diff'ов для журнала изменений досок (чистые функции, без БД).
 *
 * Зачем отдельный файл:
 * - diff пишется в `boards_log.changes` в УЖЕ человекочитаемом виде
 *   (`[{ field, from, to }]`), поэтому журнал читается без join'ов и не ломается
 *   после удаления колонок/задач/пользователей;
 * - чистые функции легко покрыть unit-тестами (tests/board-log.test.ts).
 *
 * Политика «без шума»: если поле фактически не изменилось (или изменилось
 * только форматирование даты), записи в diff нет; пустой diff → события нет.
 */
import { getBoardColumnKindLabel, getBoardTaskPriorityLabel } from 'shared/types/boards'
import { BOARD_LOG_SNIPPET_MAX } from 'shared/constants/boardLog'
import type { BoardLogFieldChange } from 'shared/types/boardLog'
import { formatBoardDayLong, normalizeBoardDayKey } from 'shared/utils/boardTaskDates'

/** Значение «не задано» в diff'ах (даты) */
export const BOARD_LOG_EMPTY_VALUE = 'не задан'
/** Исполнителей нет */
export const BOARD_LOG_NO_ASSIGNEES = 'никто'
/** Подпись пустой колонки */
export const BOARD_LOG_NO_COLUMN = 'без колонки'

/** Обрезка длинного текста до сниппета (переводы строк → пробел) */
export function toBoardLogSnippet(
  value: string | null | undefined,
  max: number = BOARD_LOG_SNIPPET_MAX
): string | null {
  const text = (value ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(1, max - 1))}…`
}

/** Нормализация значения для сравнения «изменилось ли» */
function comparable(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

function pushChange(
  changes: BoardLogFieldChange[],
  field: string,
  beforeValue: string | null,
  afterValue: string | null,
  beforeRaw: unknown,
  afterRaw: unknown
): void {
  if (comparable(beforeRaw) === comparable(afterRaw)) return
  if (beforeValue === afterValue) return
  changes.push({ field, from: beforeValue, to: afterValue })
}

/** Подпись колонки по карте имён (колонка могла быть удалена — тогда «без колонки») */
export function boardColumnLabel(
  columnId: number | null | undefined,
  columnNames: Map<number, string> | Record<number, string> | null | undefined
): string {
  const id = Number(columnId)
  if (!Number.isInteger(id) || id <= 0) return BOARD_LOG_NO_COLUMN
  if (!columnNames) return BOARD_LOG_NO_COLUMN
  if (columnNames instanceof Map) return columnNames.get(id) ?? `Колонка #${id}`
  return columnNames[id] ?? `Колонка #${id}`
}

/** Подпись списка исполнителей: «Иван, Пётр» / «никто» */
export function boardAssigneesLabel(names: ReadonlyArray<string> | null | undefined): string {
  const list = (names ?? []).map(name => (name ?? '').trim()).filter(Boolean)
  return list.length > 0 ? list.join(', ') : BOARD_LOG_NO_ASSIGNEES
}

// ============================================
// ✅ ЗАДАЧА
// ============================================

export interface BoardTaskDiffFields {
  title?: string | null
  description?: string | null
  priority?: number | string | null
  startDate?: string | null
  dueDate?: string | null
  columnId?: number | null
}

export interface BoardTaskDiffContext {
  columnNames?: Map<number, string> | Record<number, string> | null
  /** Исполнители до изменения (имена в порядке назначения) */
  assigneesBefore?: string[] | null
  /** Исполнители после изменения */
  assigneesAfter?: string[] | null
  /** Сравнивать ли состав исполнителей (если набор не трогали — false) */
  compareAssignees?: boolean
}

/** Изменения задачи «до → после» (только фактически изменившиеся поля) */
export function buildTaskChanges(
  before: BoardTaskDiffFields,
  after: BoardTaskDiffFields,
  ctx: BoardTaskDiffContext = {}
): BoardLogFieldChange[] {
  const changes: BoardLogFieldChange[] = []

  pushChange(
    changes,
    'title',
    toBoardLogSnippet(before.title, 255),
    toBoardLogSnippet(after.title, 255),
    before.title,
    after.title
  )

  pushChange(
    changes,
    'description',
    toBoardLogSnippet(before.description),
    toBoardLogSnippet(after.description),
    before.description,
    after.description
  )

  const beforePriority = Number(before.priority) || 0
  const afterPriority = Number(after.priority) || 0
  pushChange(
    changes,
    'priority',
    getBoardTaskPriorityLabel(beforePriority),
    getBoardTaskPriorityLabel(afterPriority),
    beforePriority,
    afterPriority
  )

  const beforeStart = normalizeBoardDayKey(before.startDate)
  const afterStart = normalizeBoardDayKey(after.startDate)
  pushChange(
    changes,
    'startDate',
    beforeStart ? formatBoardDayLong(beforeStart) : BOARD_LOG_EMPTY_VALUE,
    afterStart ? formatBoardDayLong(afterStart) : BOARD_LOG_EMPTY_VALUE,
    beforeStart,
    afterStart
  )

  const beforeDue = normalizeBoardDayKey(before.dueDate)
  const afterDue = normalizeBoardDayKey(after.dueDate)
  pushChange(
    changes,
    'dueDate',
    beforeDue ? formatBoardDayLong(beforeDue) : BOARD_LOG_EMPTY_VALUE,
    afterDue ? formatBoardDayLong(afterDue) : BOARD_LOG_EMPTY_VALUE,
    beforeDue,
    afterDue
  )

  pushChange(
    changes,
    'column',
    boardColumnLabel(before.columnId, ctx.columnNames),
    boardColumnLabel(after.columnId, ctx.columnNames),
    before.columnId,
    after.columnId
  )

  if (ctx.compareAssignees) {
    const beforeNames = (ctx.assigneesBefore ?? []).map(name => name.trim()).filter(Boolean)
    const afterNames = (ctx.assigneesAfter ?? []).map(name => name.trim()).filter(Boolean)
    pushChange(
      changes,
      'assignees',
      boardAssigneesLabel(beforeNames),
      boardAssigneesLabel(afterNames),
      [...beforeNames].sort().join('|'),
      [...afterNames].sort().join('|')
    )
  }

  return changes
}

/** Diff для события «задача создана»: колонка, приоритет (если задан), срок, исполнители */
export function buildTaskCreatedChanges(
  task: BoardTaskDiffFields,
  ctx: BoardTaskDiffContext = {}
): BoardLogFieldChange[] {
  const changes: BoardLogFieldChange[] = [
    {
      field: 'column',
      from: null,
      to: boardColumnLabel(task.columnId, ctx.columnNames)
    }
  ]

  const priority = Number(task.priority) || 0
  if (priority > 0) {
    changes.push({ field: 'priority', from: null, to: getBoardTaskPriorityLabel(priority) })
  }

  const due = normalizeBoardDayKey(task.dueDate)
  if (due) changes.push({ field: 'dueDate', from: null, to: formatBoardDayLong(due) })

  const assignees = (ctx.assigneesAfter ?? []).map(name => name.trim()).filter(Boolean)
  if (assignees.length > 0) {
    changes.push({ field: 'assignees', from: null, to: assignees.join(', ') })
  }

  return changes
}

/** Diff для события «задача удалена»: снимок колонки (название задачи — в entityTitle) */
export function buildTaskDeletedChanges(
  task: BoardTaskDiffFields,
  ctx: BoardTaskDiffContext = {}
): BoardLogFieldChange[] {
  return [
    {
      field: 'column',
      from: boardColumnLabel(task.columnId, ctx.columnNames),
      to: null
    }
  ]
}

// ============================================
// 🧱 КОЛОНКА / ДОСКА / ПОДЗАДАЧА / КОММЕНТАРИЙ
// ============================================

export interface BoardColumnDiffFields {
  name?: string | null
  kind?: string | null
}

export function buildColumnChanges(
  before: BoardColumnDiffFields,
  after: BoardColumnDiffFields
): BoardLogFieldChange[] {
  const changes: BoardLogFieldChange[] = []

  pushChange(
    changes,
    'name',
    toBoardLogSnippet(before.name, 255),
    toBoardLogSnippet(after.name, 255),
    before.name,
    after.name
  )

  pushChange(
    changes,
    'kind',
    getBoardColumnKindLabel(before.kind),
    getBoardColumnKindLabel(after.kind),
    before.kind,
    after.kind
  )

  return changes
}

/** Diff для события «колонка создана»: имя + тип */
export function buildColumnCreatedChanges(column: BoardColumnDiffFields): BoardLogFieldChange[] {
  return [
    { field: 'name', from: null, to: toBoardLogSnippet(column.name, 255) },
    { field: 'kind', from: null, to: getBoardColumnKindLabel(column.kind) }
  ]
}

export interface BoardDiffFields {
  name?: string | null
  description?: string | null
}

export function buildBoardChanges(
  before: BoardDiffFields,
  after: BoardDiffFields
): BoardLogFieldChange[] {
  const changes: BoardLogFieldChange[] = []

  pushChange(
    changes,
    'name',
    toBoardLogSnippet(before.name, 255),
    toBoardLogSnippet(after.name, 255),
    before.name,
    after.name
  )

  pushChange(
    changes,
    'description',
    toBoardLogSnippet(before.description),
    toBoardLogSnippet(after.description),
    before.description,
    after.description
  )

  return changes
}

export interface BoardSubtaskDiffFields {
  title?: string | null
  description?: string | null
  isCompleted?: boolean | number | null
}

export function buildSubtaskChanges(
  before: BoardSubtaskDiffFields,
  after: BoardSubtaskDiffFields
): BoardLogFieldChange[] {
  const changes: BoardLogFieldChange[] = []

  pushChange(
    changes,
    'title',
    toBoardLogSnippet(before.title, 255),
    toBoardLogSnippet(after.title, 255),
    before.title,
    after.title
  )

  pushChange(
    changes,
    'description',
    toBoardLogSnippet(before.description),
    toBoardLogSnippet(after.description),
    before.description,
    after.description
  )

  const beforeDone = Boolean(before.isCompleted)
  const afterDone = Boolean(after.isCompleted)
  pushChange(
    changes,
    'isCompleted',
    beforeDone ? 'да' : 'нет',
    afterDone ? 'да' : 'нет',
    beforeDone,
    afterDone
  )

  return changes
}

/** Diff комментария: created / updated / deleted (сниппет текста) */
export function buildCommentChanges(
  action: 'created' | 'updated' | 'deleted',
  beforeText?: string | null,
  afterText?: string | null
): BoardLogFieldChange[] {
  if (action === 'created') {
    return [{ field: 'comment', from: null, to: toBoardLogSnippet(afterText) }]
  }
  if (action === 'deleted') {
    return [{ field: 'comment', from: toBoardLogSnippet(beforeText), to: null }]
  }
  const from = toBoardLogSnippet(beforeText)
  const to = toBoardLogSnippet(afterText)
  if (from === to) return []
  return [{ field: 'comment', from, to }]
}