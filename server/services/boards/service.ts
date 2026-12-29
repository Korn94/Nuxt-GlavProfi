// server/services/boards/service.ts
/**
 * Бизнес-логика модуля «Доски задач» (v2).
 *
 * Правила:
 * - эндпоинты тонкие: валидируют вход (zod из shared/types/boards) и зовут сервис;
 * - все проверки существования/принадлежности — здесь (404/403 через createError);
 * - после каждой мутации — `notifyBoardChanged()` (единое событие-инвалидация);
 * - положение задачи = `columnId`; `completedDate` выставляется по типу колонки (`kind === 'done'`);
 * - новая задача и задача, перенесённая в колонку, встают в НАЧАЛО колонки
 *   (`order` меньше минимального в колонке, см. `nextTaskOrderTop`);
 * - прежнее место задачи (колонка + позиция) на время помнит сервер (placeHistory.ts) —
 *   чтобы завершение можно было отменить возвратом ровно туда, где задача стояла;
 * - подзадачи плоские (без parentId), тегов/вложений/истории в v2 нет.
 */
import { createError } from 'h3'
import type {
  BoardAssigneeDto,
  BoardChangedPayload,
  BoardColumnCreateInput,
  BoardColumnDto,
  BoardColumnReorderInput,
  BoardColumnUpdateInput,
  BoardCommentCreateInput,
  BoardCommentDto,
  BoardCreateInput,
  BoardDto,
  BoardFolderCreateInput,
  BoardFolderDto,
  BoardFolderUpdateInput,
  BoardSnapshotDto,
  BoardSubtaskCreateInput,
  BoardSubtaskDto,
  BoardSubtaskReorderInput,
  BoardSubtaskUpdateInput,
  BoardTaskCreateInput,
  BoardTaskDto,
  BoardTaskReorderInput,
  BoardTaskUpdateInput,
  BoardTaskWithSubtasksDto,
  BoardUpdateInput
} from 'shared/types/boards'
import { BOARD_TASK_ASSIGNEES_MAX } from 'shared/types/boards'
import { notifyBoardChanged } from '../../socket/handlers/boards'
import { toDbDateTime } from 'shared/utils/objectDates'
import { getBoardTaskDateError, normalizeBoardDayKey } from 'shared/utils/boardTaskDates'
import { mapAssignee, mapBoard, mapColumn, mapComment, mapFolder, mapSubtask, mapTask } from './mappers'
import {
  forgetBoardPlaces,
  forgetColumnPlaces,
  forgetTaskPlace,
  insertTaskAtPlace,
  placeIndexInColumn,
  readTaskPlace,
  rememberTaskPlace
} from './placeHistory'
import * as repo from './repository'

// ============================================
// 🧰 ХЕЛПЕРЫ
// ============================================

function notFound(message: string): never {
  throw createError({ statusCode: 404, statusMessage: message })
}

function forbidden(message: string): never {
  throw createError({ statusCode: 403, statusMessage: message })
}

/** Текущий момент в формате MySQL DATETIME ('YYYY-MM-DD HH:MM:SS', UTC) */
function nowMysql(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ')
}

function notify(payload: BoardChangedPayload): void {
  notifyBoardChanged(payload)
}

async function requireFolder(id: number) {
  const folder = await repo.selectFolderById(id)
  if (!folder) notFound('Папка досок не найдена')
  return folder
}

async function requireObject(id: number) {
  if (!(await repo.selectObjectExists(id))) notFound('Объект не найден')
}

async function requireBoard(id: number) {
  const found = await repo.selectBoardById(id)
  if (!found) notFound('Доска не найдена')
  return found
}

async function requireColumnInBoard(boardId: number, columnId: number) {
  const column = await repo.selectColumnById(columnId)
  if (!column || column.boardId !== boardId) notFound('Колонка не найдена на этой доске')
  return column
}

async function requireTask(taskId: number) {
  const task = await repo.selectTaskById(taskId)
  if (!task) notFound('Задача не найдена')
  return task
}

async function requireSubtask(subtaskId: number) {
  const subtask = await repo.selectSubtaskById(subtaskId)
  if (!subtask) notFound('Подзадача не найдена')
  return subtask
}

async function requireComment(commentId: number) {
  const comment = await repo.selectCommentById(commentId)
  if (!comment) notFound('Комментарий не найден')
  return comment
}

/**
 * Порядок для задачи, встающей в НАЧАЛО колонки.
 * Задачи сортируются по `order` по возрастанию (repository.selectTasksByBoard),
 * поэтому новой задаче даём значение меньше минимального в колонке (пустая колонка → 0).
 */
async function nextTaskOrderTop(columnId: number): Promise<number> {
  const min = await repo.selectMinTaskOrder(columnId)
  return min === null ? 0 : min - 1
}

/** Строка БД/вход → значение для DATETIME ('YYYY-MM-DD 00:00:00') или null */
function toTaskDateValue(value: string | null | undefined): string | null {
  return toDbDateTime(normalizeBoardDayKey(value))
}

/**
 * Проверить и нормализовать пару дат задачи (начало / срок).
 * Срок раньше даты начала → 400 с понятным сообщением
 * (для PATCH проверяется ИТОГОВАЯ пара: текущая строка + изменения).
 */
function resolveTaskDates(
  startDate: string | null | undefined,
  dueDate: string | null | undefined
): { startDate: string | null; dueDate: string | null } {
  const startDay = normalizeBoardDayKey(startDate)
  const dueDay = normalizeBoardDayKey(dueDate)
  const dateError = getBoardTaskDateError(startDay, dueDay)
  if (dateError) {
    throw createError({ statusCode: 400, statusMessage: dateError })
  }
  return { startDate: toTaskDateValue(startDay), dueDate: toTaskDateValue(dueDay) }
}

/** Финальная ли колонка (kind === 'done') */
async function isDoneColumn(columnId: number | null): Promise<boolean> {
  if (!columnId) return false
  const column = await repo.selectColumnById(columnId)
  return column?.kind === 'done'
}

// ============================================
// 👥 ИСПОЛНИТЕЛИ ЗАДАЧИ
// ============================================

/**
 * Набор ID исполнителей из входа задачи:
 * - `assigneeIds` — новый контракт (заменяет набор целиком);
 * - `assignedTo` — устаревший одиночный исполнитель (старые клиенты);
 * - ничего не передано → `undefined` (набор не меняем).
 */
function resolveAssigneeIds(input: {
  assigneeIds?: number[] | null
  assignedTo?: number | null
}): number[] | undefined {
  if (input.assigneeIds !== undefined) return input.assigneeIds ?? []
  if (input.assignedTo !== undefined) return input.assignedTo ? [input.assignedTo] : []
  return undefined
}

/**
 * Проверить исполнителей: без дублей, не больше лимита, все пользователи существуют.
 * Возвращает нормализованный список ID (порядок сохраняется).
 */
async function requireAssignees(ids: number[]): Promise<number[]> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return []
  if (unique.length > BOARD_TASK_ASSIGNEES_MAX) {
    throw createError({
      statusCode: 400,
      statusMessage: `Нельзя назначить больше ${BOARD_TASK_ASSIGNEES_MAX} исполнителей`
    })
  }
  const rows = await repo.selectUsersByIds(unique)
  const found = new Set(rows.map(row => row.id))
  if (unique.some(id => !found.has(id))) {
    throw createError({ statusCode: 400, statusMessage: 'Исполнитель не найден' })
  }
  return unique
}

/** Справочник исполнителей для выбора в UI (активные пользователи, кроме партнёров) */
export async function listAssignees(): Promise<BoardAssigneeDto[]> {
  const rows = await repo.selectAssignees()
  return rows.map(mapAssignee)
}

// ============================================
// 📁 ПАПКИ ДОСОК
// ============================================

export async function getFolder(id: number): Promise<BoardFolderDto> {
  const row = await requireFolder(id)
  return mapFolder(row, row.boardsCount)
}

export async function listFolders(): Promise<BoardFolderDto[]> {
  const rows = await repo.selectFolders()
  return rows.map(row => mapFolder(row, row.boardsCount))
}

export async function createFolder(input: BoardFolderCreateInput, userId: number): Promise<BoardFolderDto> {
  const order = (await repo.selectMaxFolderOrder()) + 1
  const row = await repo.insertFolder({
    name: input.name,
    description: input.description ?? null,
    category: input.category,
    order,
    createdBy: userId
  })
  return mapFolder(row, row.boardsCount)
}

export async function updateFolder(id: number, input: BoardFolderUpdateInput): Promise<BoardFolderDto> {
  await requireFolder(id)
  const row = await repo.updateFolderById(id, input)
  if (!row) notFound('Папка досок не найдена')
  return mapFolder(row, row.boardsCount)
}

export async function deleteFolder(id: number): Promise<void> {
  await requireFolder(id)
  await repo.deleteFolderById(id)
}

export async function reorderFolders(items: Array<{ id: number; order: number }>): Promise<void> {
  await repo.updateFoldersOrder(items)
}

// ============================================
// 🗂️ ДОСКИ
// ============================================

export async function listBoards(folderId?: number): Promise<BoardDto[]> {
  if (folderId !== undefined) await requireFolder(folderId)
  const rows = await repo.selectBoards(folderId)
  return rows.map(row => mapBoard(row.board, row.object))
}

export async function getBoard(id: number): Promise<BoardDto> {
  const found = await requireBoard(id)
  return mapBoard(found.board, found.object)
}

export async function createBoard(input: BoardCreateInput, userId: number): Promise<BoardDto> {
  await requireFolder(input.folderId)
  if (input.objectId != null) await requireObject(input.objectId)

  const order = (await repo.selectMaxBoardOrder(input.folderId)) + 1
  const created = await repo.insertBoard({
    name: input.name,
    description: input.description ?? null,
    folderId: input.folderId,
    objectId: input.objectId ?? null,
    order,
    createdBy: userId
  })
  return mapBoard(created.board, created.object)
}

export async function updateBoard(id: number, input: BoardUpdateInput): Promise<BoardDto> {
  await requireBoard(id)
  if (input.folderId !== undefined) await requireFolder(input.folderId)
  if (input.objectId != null) await requireObject(input.objectId)

  const updated = await repo.updateBoardById(id, input)
  if (!updated) notFound('Доска не найдена')
  return mapBoard(updated.board, updated.object)
}

export async function deleteBoard(id: number): Promise<void> {
  await requireBoard(id)
  await repo.deleteBoardById(id)
  forgetBoardPlaces(id)
}

/**
 * Агрегат доски для страницы канбана: 5 запросов, без N+1.
 */
export async function getBoardSnapshot(boardId: number): Promise<BoardSnapshotDto> {
  const found = await requireBoard(boardId)

  const [columns, tasks] = await Promise.all([
    repo.selectColumnsByBoard(boardId),
    repo.selectTasksByBoard(boardId)
  ])

  const taskIds = tasks.map(task => task.id)
  const [subtasksByTask, assigneesByTask] = await Promise.all([
    repo.selectSubtasksByTasks(taskIds),
    repo.selectAssigneesByTasks(taskIds)
  ])

  return {
    board: mapBoard(found.board, found.object),
    columns: columns.map(mapColumn),
    tasks: tasks.map(task => ({
      ...mapTask(task, assigneesByTask.get(task.id) ?? []),
      subtasks: (subtasksByTask.get(task.id) ?? []).map(mapSubtask)
    }))
  }
}

// ============================================
// 🧱 КОЛОНКИ
// ============================================

export async function listColumns(boardId: number): Promise<BoardColumnDto[]> {
  await requireBoard(boardId)
  const rows = await repo.selectColumnsByBoard(boardId)
  return rows.map(mapColumn)
}

export async function createColumn(boardId: number, input: BoardColumnCreateInput): Promise<BoardColumnDto> {
  await requireBoard(boardId)
  const order = input.order ?? (await repo.selectMaxColumnOrder(boardId)) + 1

  const row = await repo.insertColumn({
    boardId,
    name: input.name,
    kind: input.kind,
    order
  })
  const column = mapColumn(row)
  notify({ boardId, entity: 'column', action: 'created' })
  return column
}

export async function updateColumn(
  boardId: number,
  columnId: number,
  input: BoardColumnUpdateInput
): Promise<BoardColumnDto> {
  await requireColumnInBoard(boardId, columnId)
  const row = await repo.updateColumnById(columnId, {
    name: input.name,
    kind: input.kind,
    order: input.order
  })
  if (!row) notFound('Колонка не найдена')

  // Если колонка стала финальной/перестала быть финальной — синхронизируем completedDate задач
  if (input.kind !== undefined) {
    const nowDone = input.kind === 'done'
    const taskRows = await repo.selectTasksByBoard(boardId)
    for (const task of taskRows) {
      if (task.columnId !== columnId) continue
      if (nowDone && !task.completedDate) {
        await repo.updateTaskById(task.id, { completedDate: nowMysql() })
      } else if (!nowDone && task.completedDate) {
        await repo.updateTaskById(task.id, { completedDate: null })
      }
    }
  }

  const column = mapColumn(row)
  notify({ boardId, entity: 'column', action: 'updated' })
  return column
}

export async function deleteColumn(boardId: number, columnId: number): Promise<void> {
  await requireColumnInBoard(boardId, columnId)
  // Задачи не осиротеют молча: колонку с задачами удалять нельзя (409)
  if ((await repo.countTasksInColumn(columnId)) > 0) {
    throw createError({
      statusCode: 409,
      statusMessage: 'В колонке есть задачи — перенесите их перед удалением'
    })
  }
  await repo.deleteColumnById(columnId)
  forgetColumnPlaces(columnId)
  notify({ boardId, entity: 'column', action: 'deleted' })
}

export async function reorderColumns(
  boardId: number,
  input: BoardColumnReorderInput
): Promise<BoardColumnDto[]> {
  await requireBoard(boardId)

  for (const item of input.items) {
    await requireColumnInBoard(boardId, item.id)
  }
  await repo.updateColumnsOrder(input.items)

  notify({ boardId, entity: 'column', action: 'reordered' })
  return listColumns(boardId)
}

// ============================================
// ✅ ЗАДАЧИ
// ============================================

export async function getTask(taskId: number): Promise<BoardTaskWithSubtasksDto> {
  const task = await requireTask(taskId)
  const [subtasks, assignees] = await Promise.all([
    repo.selectSubtasksByTask(taskId),
    repo.selectAssigneesByTask(taskId)
  ])
  return { ...mapTask(task, assignees), subtasks: subtasks.map(mapSubtask) }
}

export async function listTasks(boardId: number): Promise<BoardTaskDto[]> {
  await requireBoard(boardId)
  const rows = await repo.selectTasksByBoard(boardId)
  const assigneesByTask = await repo.selectAssigneesByTasks(rows.map(row => row.id))
  return rows.map(row => mapTask(row, assigneesByTask.get(row.id) ?? []))
}

export async function createTask(
  boardId: number,
  input: BoardTaskCreateInput,
  userId: number
): Promise<BoardTaskDto> {
  await requireBoard(boardId)
  await requireColumnInBoard(boardId, input.columnId)

  // Срок не может быть раньше даты начала + даты нормализуем к «дню» для DATETIME
  const dates = resolveTaskDates(input.startDate, input.dueDate)

  // Исполнители: проверяем существование пользователей (набор — из assigneeIds/assignedTo)
  const assigneeIds = await requireAssignees(resolveAssigneeIds(input) ?? [])

  const order = await nextTaskOrderTop(input.columnId)
  const created = await repo.insertTask({
    boardId,
    columnId: input.columnId,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority,
    // assigned_to — зеркало первого исполнителя (для старых клиентов и дашборда)
    assignedTo: assigneeIds[0] ?? null,
    startDate: dates.startDate,
    dueDate: dates.dueDate,
    order,
    createdBy: userId
  })

  if (assigneeIds.length > 0) await repo.replaceTaskAssignees(created.id, assigneeIds)

  let row = created
  if (await isDoneColumn(input.columnId)) {
    row = (await repo.updateTaskById(created.id, { completedDate: nowMysql() })) ?? created
  }

  const assignees = assigneeIds.length > 0 ? await repo.selectAssigneesByTask(created.id) : []

  notify({ boardId, entity: 'task', action: 'created' })
  return mapTask(row, assignees)
}

export async function updateTask(taskId: number, input: BoardTaskUpdateInput): Promise<BoardTaskDto> {
  const current = await requireTask(taskId)

  // В PATCH может прийти только одна из дат — сверяем итоговую пару
  const dates = resolveTaskDates(
    input.startDate !== undefined ? input.startDate : current.startDate,
    input.dueDate !== undefined ? input.dueDate : current.dueDate
  )

  // undefined — набор исполнителей не меняем; массив (в т.ч. пустой) — заменяем целиком
  const resolvedAssignees = resolveAssigneeIds(input)
  const assigneeIds =
    resolvedAssignees === undefined ? undefined : await requireAssignees(resolvedAssignees)

  const patch: Parameters<typeof repo.updateTaskById>[1] = {
    title: input.title,
    description: input.description,
    priority: input.priority
  }
  // assigned_to — зеркало первого исполнителя (для старых клиентов и дашборда)
  if (assigneeIds !== undefined) patch.assignedTo = assigneeIds[0] ?? null
  if (input.startDate !== undefined) patch.startDate = dates.startDate
  if (input.dueDate !== undefined) patch.dueDate = dates.dueDate

  if (input.columnId !== undefined && input.columnId !== current.columnId) {
    await requireColumnInBoard(current.boardId, input.columnId)
    // Запоминаем прежнее место: «Вернуть» должен возвращать задачу туда, где она стояла
    if (current.columnId !== null) {
      const before = await repo.selectTasksByBoard(current.boardId)
      rememberTaskPlace(taskId, {
        boardId: current.boardId,
        columnId: current.columnId,
        index: placeIndexInColumn(before, taskId)
      })
    }
    patch.columnId = input.columnId
    // Перенос в другую колонку — в начало списка
    patch.order = await nextTaskOrderTop(input.columnId)
    // completedDate — по типу колонки (kind === 'done')
    patch.completedDate = (await isDoneColumn(input.columnId))
      ? current.completedDate ?? nowMysql()
      : null
  }

  const row = await repo.updateTaskById(taskId, patch)
  if (!row) notFound('Задача не найдена')

  if (assigneeIds !== undefined) await repo.replaceTaskAssignees(taskId, assigneeIds)

  const assignees = await repo.selectAssigneesByTask(taskId)

  notify({ boardId: current.boardId, entity: 'task', action: 'updated' })
  return mapTask(row, assignees)
}

/**
 * ↩️ Вернуть задачу на прежнее место (память о нём — placeHistory.ts).
 *
 * Используется кнопкой «Вернуть» на завершённой карточке и тостом «Отменить»
 * после завершения: возвращаем и прежнюю колонку, и прежнюю позицию в ней
 * (колонка перенумеровывается целиком, относительный порядок остальных задач
 * не меняется). `completedDate` синхронизируется с типом колонки — как в updateTask.
 *
 * Прежнее место неизвестно (истёк срок памяти / рестарт сервера / колонку удалили)
 * или задача уже не завершена → 409: клиент откатывается к возврату в первую
 * незавершающую колонку.
 */
export async function restoreTaskPlace(taskId: number): Promise<BoardTaskDto> {
  const current = await requireTask(taskId)
  const place = readTaskPlace(taskId)

  if (!place || place.boardId !== current.boardId) {
    forgetTaskPlace(taskId)
    throw createError({
      statusCode: 409,
      statusMessage: 'Прежнее место задачи неизвестно — вернуть некуда'
    })
  }

  // Колонка могла быть удалена, пока задача стояла в завершающей
  const column = await repo.selectColumnById(place.columnId)
  if (!column || column.boardId !== current.boardId) {
    forgetTaskPlace(taskId)
    throw createError({
      statusCode: 409,
      statusMessage: 'Прежняя колонка задачи удалена — вернуть некуда'
    })
  }

  // Отменять имеет смысл только завершённую задачу (защита от гонок с другими пользователями)
  const completed = Boolean(current.completedDate) || (await isDoneColumn(current.columnId))
  if (!completed) {
    forgetTaskPlace(taskId)
    throw createError({ statusCode: 409, statusMessage: 'Задача уже не завершена — отменять нечего' })
  }

  // Прежняя колонка + позиция: вставляем задачу на сохранённый индекс и перенумеровываем колонку
  const tasks = await repo.selectTasksByBoard(current.boardId)
  const columnTasks = tasks.filter(task => task.columnId === place.columnId && task.id !== taskId)
  const ordered = insertTaskAtPlace(columnTasks, current, place.index)
  await repo.updateTasksOrder(
    ordered.map((task, position) => ({
      id: task.id,
      columnId: place.columnId,
      order: position + 1
    }))
  )

  const row = await repo.updateTaskById(taskId, {
    completedDate: column.kind === 'done' ? current.completedDate ?? nowMysql() : null
  })
  if (!row) notFound('Задача не найдена')

  forgetTaskPlace(taskId)

  const assignees = await repo.selectAssigneesByTask(taskId)

  notify({ boardId: current.boardId, entity: 'task', action: 'updated' })
  return mapTask(row, assignees)
}

export async function deleteTask(taskId: number): Promise<void> {
  const task = await requireTask(taskId)
  await repo.deleteTaskById(taskId)
  forgetTaskPlace(taskId)
  notify({ boardId: task.boardId, entity: 'task', action: 'deleted' })
}

export async function reorderTasks(
  boardId: number,
  input: BoardTaskReorderInput
): Promise<BoardTaskDto[]> {
  await requireBoard(boardId)

  const refs = await repo.selectTaskRefs(input.items.map(item => item.id))
  const refMap = new Map(refs.map(ref => [ref.id, ref]))

  for (const item of input.items) {
    const ref = refMap.get(item.id)
    if (!ref || ref.boardId !== boardId) notFound('Задача не найдена на этой доске')
    await requireColumnInBoard(boardId, item.columnId)
  }

  // Запоминаем прежние места задач, сменивших колонку (drag & drop в завершающую — тоже
  // «завершение»: его тоже можно отменить возвратом на прежнее место)
  const movedAcrossColumns = input.items.flatMap(item => {
    const ref = refMap.get(item.id)
    if (!ref || ref.columnId === null || ref.columnId === item.columnId) return []
    return [{ id: item.id, columnId: ref.columnId }]
  })
  if (movedAcrossColumns.length > 0) {
    const before = await repo.selectTasksByBoard(boardId)
    for (const moved of movedAcrossColumns) {
      rememberTaskPlace(moved.id, {
        boardId,
        columnId: moved.columnId,
        index: placeIndexInColumn(before, moved.id)
      })
    }
  }

  await repo.updateTasksOrder(input.items)

  // Синхронизируем completedDate с типом колонки (done / не done)
  const doneByColumn = new Map<number, boolean>()
  for (const item of input.items) {
    let done = doneByColumn.get(item.columnId)
    if (done === undefined) {
      done = await isDoneColumn(item.columnId)
      doneByColumn.set(item.columnId, done)
    }
    const ref = refMap.get(item.id)
    if (!ref) continue
    if (done && !ref.completedDate) {
      await repo.updateTaskById(item.id, { completedDate: nowMysql() })
    } else if (!done && ref.completedDate) {
      await repo.updateTaskById(item.id, { completedDate: null })
    }
  }

  notify({ boardId, entity: 'task', action: 'reordered' })
  return listTasks(boardId)
}

// ============================================
// ☑️ ПОДЗАДАЧИ (плоские)
// ============================================

export async function listSubtasks(taskId: number): Promise<BoardSubtaskDto[]> {
  await requireTask(taskId)
  const rows = await repo.selectSubtasksByTask(taskId)
  return rows.map(mapSubtask)
}

export async function createSubtask(
  taskId: number,
  input: BoardSubtaskCreateInput
): Promise<BoardSubtaskDto> {
  const task = await requireTask(taskId)
  const order = (await repo.selectMaxSubtaskOrder(taskId)) + 1

  const row = await repo.insertSubtask({
    taskId,
    title: input.title,
    description: input.description ?? null,
    order
  })

  notify({ boardId: task.boardId, entity: 'subtask', action: 'created' })
  return mapSubtask(row)
}

export async function updateSubtask(
  subtaskId: number,
  input: BoardSubtaskUpdateInput
): Promise<BoardSubtaskDto> {
  const current = await requireSubtask(subtaskId)
  const task = await requireTask(current.taskId)

  const patch: Parameters<typeof repo.updateSubtaskById>[1] = {
    title: input.title,
    description: input.description
  }

  if (input.isCompleted !== undefined && input.isCompleted !== Boolean(current.isCompleted)) {
    patch.isCompleted = input.isCompleted
    patch.completedAt = input.isCompleted ? nowMysql() : null
  }

  const row = await repo.updateSubtaskById(subtaskId, patch)
  if (!row) notFound('Подзадача не найдена')

  notify({ boardId: task.boardId, entity: 'subtask', action: 'updated' })
  return mapSubtask(row)
}

export async function deleteSubtask(subtaskId: number): Promise<void> {
  const current = await requireSubtask(subtaskId)
  const task = await requireTask(current.taskId)

  await repo.deleteSubtaskById(subtaskId)
  notify({ boardId: task.boardId, entity: 'subtask', action: 'deleted' })
}

export async function reorderSubtasks(
  taskId: number,
  input: BoardSubtaskReorderInput
): Promise<BoardSubtaskDto[]> {
  const task = await requireTask(taskId)

  for (const item of input.items) {
    const subtask = await requireSubtask(item.id)
    if (subtask.taskId !== taskId) notFound('Подзадача не найдена у этой задачи')
  }
  await repo.updateSubtasksOrder(input.items)

  notify({ boardId: task.boardId, entity: 'subtask', action: 'reordered' })
  return listSubtasks(taskId)
}

// ============================================
// 💬 КОММЕНТАРИИ
// ============================================

export async function listComments(taskId: number): Promise<BoardCommentDto[]> {
  await requireTask(taskId)
  const rows = await repo.selectCommentsByTask(taskId)
  return rows.map(mapComment)
}

export async function createComment(
  taskId: number,
  userId: number,
  input: BoardCommentCreateInput
): Promise<BoardCommentDto> {
  const task = await requireTask(taskId)

  const row = await repo.insertComment({ taskId, userId, comment: input.comment })

  notify({ boardId: task.boardId, entity: 'comment', action: 'created' })
  return mapComment(row)
}

export async function updateComment(
  commentId: number,
  userId: number,
  isAdmin: boolean,
  input: BoardCommentCreateInput
): Promise<BoardCommentDto> {
  const current = await requireComment(commentId)
  if (!isAdmin && current.userId !== userId) forbidden('Редактировать можно только свой комментарий')

  const task = await requireTask(current.taskId)
  const row = await repo.updateCommentById(commentId, input.comment)
  if (!row) notFound('Комментарий не найден')

  notify({ boardId: task.boardId, entity: 'comment', action: 'updated' })
  return mapComment(row)
}

export async function deleteComment(commentId: number, userId: number, isAdmin: boolean): Promise<void> {
  const current = await requireComment(commentId)
  if (!isAdmin && current.userId !== userId) forbidden('Удалить можно только свой комментарий')

  const task = await requireTask(current.taskId)
  await repo.deleteCommentById(commentId)

  notify({ boardId: task.boardId, entity: 'comment', action: 'deleted' })
}
