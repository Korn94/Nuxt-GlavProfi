// server/services/boards/service.ts
/**
 * Бизнес-логика модуля «Доски задач» (v2).
 *
 * Правила:
 * - эндпоинты тонкие: валидируют вход (zod из shared/types/boards), берут актора
 *   из JWT (`requireBoardUser`) и зовут сервис;
 * - все проверки существования/принадлежности — здесь (404/403 через createError);
 * - после каждой мутации — `notifyBoardChanged()` (единое событие-инвалидация);
 * - положение задачи = `columnId`; `completedDate` выставляется по типу колонки (`kind === 'done'`);
 * - новая задача и задача, перенесённая в колонку, встают в НАЧАЛО колонки
 *   (`order` меньше минимального в колонке, см. `nextTaskOrderTop`);
 * - прежнее место задачи (колонка + позиция) на время помнит сервер (placeHistory.ts) —
 *   чтобы завершение можно было отменить возвратом ровно туда, где задача стояла;
 * - подзадачи плоские (без parentId), тегов/вложений в v2 нет.
 *
 * 🕘 Журнал и 🔔 уведомления:
 * - журнал: `recordBoardEvent(actor, …)` (log.ts) — пишем по факту изменения
 *   (пустой diff → записи нет; перестановки без переноса — не пишем);
 * - уведомления: `notifyBoardEvent(...)` (notifications/board/notify.ts) — типы
 *   board.task_assigned / commented / completed / returned / due_changed / deleted;
 *   гейт — настройки доски `notifications.*` (`boards.settings` передаём через
 *   `boardNotifyInfo`, чтобы не читать доску лишний раз);
 *   ПЕРЕНОСЫ между колонками (кроме завершения/возврата) уведомлениями не шлём —
 *   только журнал (главный источник шума).
 * - ошибки журнала/уведомлений не ломают мутацию (ловятся внутри recordBoardEvent
 *   и notifyBoardEvent).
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
import type { BoardSettings, BoardSettingsPatch } from 'shared/types/boardSettings'
import { applyBoardSettingsPatch, normalizeBoardSettings } from 'shared/utils/boardSettings'
import { NOTIFICATION_TYPES } from 'shared/constants/notifications'
import type { BoardLogAction } from 'shared/constants/boardLog'
import type { BoardLogFieldChange, BoardLogListQuery, BoardLogListResponse } from 'shared/types/boardLog'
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
import {
  buildBoardChanges,
  buildColumnChanges,
  buildColumnCreatedChanges,
  buildCommentChanges,
  buildSubtaskChanges,
  buildTaskChanges,
  buildTaskCreatedChanges,
  buildTaskDeletedChanges,
  toBoardLogSnippet
} from './logDiff'
import { listBoardLog, recordBoardEvent, type BoardActor } from './log'
import {
  autoSubscribeBoardCreator,
  autoSubscribeTaskCreator,
  getSubscriberFlags
} from './subscribers'
import { autoSubscribeTaskCommentAuthor, getTaskSubscriberFlags } from './taskSubscribers'
import { notifyBoardEvent } from '../notifications/board/notify'
import { collectBoardAudience, type BoardAudienceMember } from '../notifications/board/audience'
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
// 🕘 ЖУРНАЛ И УВЕДОМЛЕНИЯ — ХЕЛПЕРЫ
// ============================================

/** Карта «id колонки → имя» (для diff'ов журнала и текстов уведомлений) */
async function columnNamesOf(boardId: number): Promise<Map<number, string>> {
  const columns = await repo.selectColumnsByBoard(boardId)
  return new Map(columns.map(column => [column.id, column.name]))
}

/** Имя колонки из карты (null — колонка не найдена/не задана) */
function columnNameOf(
  columnNames: Map<number, string>,
  columnId: number | null | undefined
): string | null {
  if (columnId == null) return null
  return columnNames.get(Number(columnId)) ?? null
}

/**
 * Данные доски для уведомления: id, имя, папка (для deep-link) и `settings`
 * (сырое значение `boards.settings` — гейт настроек доски в `notifyBoardEvent`).
 */
async function boardNotifyInfo(boardId: number): Promise<{
  id: number
  name: string
  folderId: number | null
  settings: unknown
}> {
  const found = await repo.selectBoardById(boardId)
  return {
    id: boardId,
    name: found?.board.name ?? 'Доска',
    folderId: found?.board.folderId != null ? Number(found.board.folderId) : null,
    settings: found?.board.settings ?? null
  }
}

/** Действие журнала при переносе задачи между колонками */
function resolveColumnAction(wasDone: boolean, targetDone: boolean): BoardLogAction {
  if (targetDone) return wasDone ? 'moved' : 'completed'
  return wasDone ? 'reopened' : 'moved'
}

/** Данные для notifyBoardEvent по задаче (единая точка, чтобы не дублировать поля) */
function taskNotifyInput(input: {
  logId: number | null
  type: string
  board: { id: number; name: string; folderId: number | null; settings?: unknown }
  task: { id: number; title: string }
  actor: BoardActor
  columnName?: string | null
  due?: { from?: string | null; to?: string | null } | null
  commentSnippet?: string | null
  assigneeNames?: string[] | null
  audience?: BoardAudienceMember[] | null
}) {
  return {
    logId: input.logId,
    type: input.type,
    board: input.board,
    task: input.task,
    actor: { id: Number(input.actor.id), name: input.actor.name ?? null },
    columnName: input.columnName ?? null,
    due: input.due ?? null,
    commentSnippet: input.commentSnippet ?? null,
    assigneeNames: input.assigneeNames ?? null,
    audience: input.audience ?? null
  }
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

export async function listBoards(folderId?: number, viewerId?: number | null): Promise<BoardDto[]> {
  if (folderId !== undefined) await requireFolder(folderId)
  const rows = await repo.selectBoards(folderId)
  const { counts, subscribedIds } = await getSubscriberFlags(
    rows.map(row => row.board.id),
    viewerId
  )
  return rows.map(row =>
    mapBoard(row.board, row.object, {
      isSubscribed: subscribedIds.has(row.board.id),
      subscribersCount: counts.get(row.board.id) ?? 0
    })
  )
}

export async function getBoard(id: number, viewerId?: number | null): Promise<BoardDto> {
  const found = await requireBoard(id)
  const { counts, subscribedIds } = await getSubscriberFlags([id], viewerId)
  return mapBoard(found.board, found.object, {
    isSubscribed: subscribedIds.has(id),
    subscribersCount: counts.get(id) ?? 0
  })
}

export async function createBoard(input: BoardCreateInput, actor: BoardActor): Promise<BoardDto> {
  await requireFolder(input.folderId)
  if (input.objectId != null) await requireObject(input.objectId)

  const order = (await repo.selectMaxBoardOrder(input.folderId)) + 1
  const created = await repo.insertBoard({
    name: input.name,
    description: input.description ?? null,
    folderId: input.folderId,
    objectId: input.objectId ?? null,
    order,
    createdBy: actor.id
  })

  // Создатель доски сразу становится её подписчиком (ошибка не ломает создание)
  await autoSubscribeBoardCreator(created.board.id, actor.id)

  await recordBoardEvent(actor, {
    boardId: created.board.id,
    entity: 'board',
    entityId: created.board.id,
    entityTitle: created.board.name,
    action: 'created',
    changes: [{ field: 'name', from: null, to: toBoardLogSnippet(created.board.name, 255) }]
  })
  notify({ boardId: created.board.id, entity: 'board', action: 'created' })

  return getBoard(created.board.id, actor.id)
}

export async function updateBoard(
  id: number,
  input: BoardUpdateInput,
  actor: BoardActor
): Promise<BoardDto> {
  const current = await requireBoard(id)
  if (input.folderId !== undefined) await requireFolder(input.folderId)
  if (input.objectId != null) await requireObject(input.objectId)

  const updated = await repo.updateBoardById(id, input)
  if (!updated) notFound('Доска не найдена')

  const changes = buildBoardChanges(current.board, updated.board)
  if (changes.length > 0) {
    await recordBoardEvent(actor, {
      boardId: id,
      entity: 'board',
      entityId: id,
      entityTitle: updated.board.name,
      action: 'updated',
      changes
    })
  }
  notify({ boardId: id, entity: 'board', action: 'updated' })

  const { counts, subscribedIds } = await getSubscriberFlags([id], actor.id)
  return mapBoard(updated.board, updated.object, {
    isSubscribed: subscribedIds.has(id),
    subscribersCount: counts.get(id) ?? 0
  })
}

/**
 * Удаление доски. Журнал доски удаляется каскадом вместе с ней (писать
 * «доска удалена» в журнал, который тут же исчезнет, смысла нет).
 */
export async function deleteBoard(id: number): Promise<void> {
  await requireBoard(id)
  await repo.deleteBoardById(id)
  forgetBoardPlaces(id)
  notify({ boardId: id, entity: 'board', action: 'deleted' })
}

// ============================================
// ⚙️ НАСТРОЙКИ ДОСКИ (индивидуальные, сейчас — заглушки)
// ============================================

/** Эффективные настройки доски (дефолты + сохранённые переопределения) */
export async function getBoardSettings(boardId: number): Promise<BoardSettings> {
  const found = await requireBoard(boardId)
  return normalizeBoardSettings(found.board.settings)
}

/**
 * Частичное обновление настроек доски (семантика патча — как у /api/settings):
 * ключа нет — не менять, null — сбросить к дефолту, значение — установить.
 *
 * ⚠️ Пока настройки — заглушки, журнал доски не пишем (иначе он забьётся
 * событиями «Скоро»-тумблеров): только сохраняем sparse JSON (пустой → NULL)
 * и рассылаем `board:changed` — клиенты перечитают снапшот.
 */
export async function patchBoardSettings(
  boardId: number,
  patch: BoardSettingsPatch
): Promise<BoardSettings> {
  const found = await requireBoard(boardId)
  const next = applyBoardSettingsPatch(found.board.settings, patch)
  // Пустой diff = всё как по умолчанию → храним NULL (нет лишнего JSON в БД)
  const stored = Object.keys(next).length > 0 ? next : null

  const updated = await repo.updateBoardSettingsById(boardId, stored)
  if (!updated) notFound('Доска не найдена')

  notify({ boardId, entity: 'board', action: 'updated' })
  return normalizeBoardSettings(updated.board.settings)
}

/**
 * Агрегат доски для страницы канбана: пакетные выборки, без N+1.
 * `viewerId` — для флагов подписки: `isSubscribed`/`subscribersCount` у доски
 * и `isSubscribed` у каждой задачи (`board_task_subscribers`).
 */
export async function getBoardSnapshot(
  boardId: number,
  viewerId?: number | null
): Promise<BoardSnapshotDto> {
  const found = await requireBoard(boardId)

  const [columns, tasks] = await Promise.all([
    repo.selectColumnsByBoard(boardId),
    repo.selectTasksByBoard(boardId)
  ])

  const taskIds = tasks.map(task => task.id)
  const [subtasksByTask, assigneesByTask, subscriberFlags, taskSubscriberFlags] = await Promise.all([
    repo.selectSubtasksByTasks(taskIds),
    repo.selectAssigneesByTasks(taskIds),
    getSubscriberFlags([boardId], viewerId),
    getTaskSubscriberFlags(taskIds, viewerId)
  ])

  return {
    board: mapBoard(found.board, found.object, {
      isSubscribed: subscriberFlags.subscribedIds.has(boardId),
      subscribersCount: subscriberFlags.counts.get(boardId) ?? 0
    }),
    columns: columns.map(mapColumn),
    tasks: tasks.map(task => ({
      ...mapTask(task, assigneesByTask.get(task.id) ?? [], {
        isSubscribed: taskSubscriberFlags.subscribedIds.has(task.id)
      }),
      subtasks: (subtasksByTask.get(task.id) ?? []).map(mapSubtask)
    }))
  }
}

// ============================================
// 🕘 ЖУРНАЛ ИЗМЕНЕНИЙ ДОСКИ
// ============================================

/**
 * Журнал изменений доски (с фильтрами, фасетами и пагинацией).
 * Доступ проверяет ручка (`boards:view`), существование доски — здесь.
 */
export async function getBoardLog(
  boardId: number,
  query: BoardLogListQuery = {}
): Promise<BoardLogListResponse> {
  await requireBoard(boardId)
  return listBoardLog(boardId, query)
}

// ============================================
// 🧱 КОЛОНКИ
// ============================================

export async function listColumns(boardId: number): Promise<BoardColumnDto[]> {
  await requireBoard(boardId)
  const rows = await repo.selectColumnsByBoard(boardId)
  return rows.map(mapColumn)
}

export async function createColumn(
  boardId: number,
  input: BoardColumnCreateInput,
  actor: BoardActor
): Promise<BoardColumnDto> {
  await requireBoard(boardId)
  const order = input.order ?? (await repo.selectMaxColumnOrder(boardId)) + 1

  const row = await repo.insertColumn({
    boardId,
    name: input.name,
    kind: input.kind,
    order
  })
  const column = mapColumn(row)

  await recordBoardEvent(actor, {
    boardId,
    entity: 'column',
    entityId: column.id,
    entityTitle: column.name,
    action: 'created',
    changes: buildColumnCreatedChanges(row)
  })
  notify({ boardId, entity: 'column', action: 'created' })
  return column
}

export async function updateColumn(
  boardId: number,
  columnId: number,
  input: BoardColumnUpdateInput,
  actor: BoardActor
): Promise<BoardColumnDto> {
  const current = await requireColumnInBoard(boardId, columnId)
  const row = await repo.updateColumnById(columnId, {
    name: input.name,
    kind: input.kind,
    order: input.order
  })
  if (!row) notFound('Колонка не найдена')

  // Если колонка стала финальной/перестала быть финальной — синхронизируем completedDate задач.
  // ⚠️ В журнал пишем ОДНУ запись (изменение колонки), а не по событию на задачу — иначе шум.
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

  const changes = buildColumnChanges(current, row)
  if (changes.length > 0) {
    await recordBoardEvent(actor, {
      boardId,
      entity: 'column',
      entityId: columnId,
      entityTitle: row.name,
      action: 'updated',
      changes
    })
  }

  const column = mapColumn(row)
  notify({ boardId, entity: 'column', action: 'updated' })
  return column
}

export async function deleteColumn(boardId: number, columnId: number, actor: BoardActor): Promise<void> {
  const current = await requireColumnInBoard(boardId, columnId)
  // Задачи не осиротеют молча: колонку с задачами удалять нельзя (409)
  if ((await repo.countTasksInColumn(columnId)) > 0) {
    throw createError({
      statusCode: 409,
      statusMessage: 'В колонке есть задачи — перенесите их перед удалением'
    })
  }
  await repo.deleteColumnById(columnId)
  forgetColumnPlaces(columnId)

  await recordBoardEvent(actor, {
    boardId,
    entity: 'column',
    entityId: columnId,
    entityTitle: current.name,
    action: 'deleted',
    changes: [{ field: 'name', from: toBoardLogSnippet(current.name, 255), to: null }]
  })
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

export async function getTask(
  taskId: number,
  viewerId?: number | null
): Promise<BoardTaskWithSubtasksDto> {
  const task = await requireTask(taskId)
  const [subtasks, assignees, subscriberFlags] = await Promise.all([
    repo.selectSubtasksByTask(taskId),
    repo.selectAssigneesByTask(taskId),
    getTaskSubscriberFlags([taskId], viewerId)
  ])
  return {
    ...mapTask(task, assignees, { isSubscribed: subscriberFlags.subscribedIds.has(taskId) }),
    subtasks: subtasks.map(mapSubtask)
  }
}

export async function listTasks(
  boardId: number,
  viewerId?: number | null
): Promise<BoardTaskDto[]> {
  await requireBoard(boardId)
  const rows = await repo.selectTasksByBoard(boardId)
  const taskIds = rows.map(row => row.id)
  const [assigneesByTask, subscriberFlags] = await Promise.all([
    repo.selectAssigneesByTasks(taskIds),
    getTaskSubscriberFlags(taskIds, viewerId)
  ])
  return rows.map(row =>
    mapTask(row, assigneesByTask.get(row.id) ?? [], {
      isSubscribed: subscriberFlags.subscribedIds.has(row.id)
    })
  )
}

/** Флаг «я слежу за задачей» для DTO (одна выборка) */
async function taskSubscriptionFlag(
  taskId: number,
  viewerId?: number | null
): Promise<{ isSubscribed: boolean }> {
  const { subscribedIds } = await getTaskSubscriberFlags([taskId], viewerId)
  return { isSubscribed: subscribedIds.has(taskId) }
}

export async function createTask(
  boardId: number,
  input: BoardTaskCreateInput,
  actor: BoardActor
): Promise<BoardTaskDto> {
  const found = await requireBoard(boardId)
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
    createdBy: actor.id
  })

  if (assigneeIds.length > 0) await repo.replaceTaskAssignees(created.id, assigneeIds)

  // 👥 Автор задачи автоматически подписывается на доску
  // (настройка доски `subscriptions.autoSubscribeCreator`, ошибка не ломает создание)
  await autoSubscribeTaskCreator(boardId, actor.id, normalizeBoardSettings(found.board.settings))

  let row = created
  if (await isDoneColumn(input.columnId)) {
    row = (await repo.updateTaskById(created.id, { completedDate: nowMysql() })) ?? created
  }

  const assignees = assigneeIds.length > 0 ? await repo.selectAssigneesByTask(created.id) : []
  const assigneeNames = assignees.map(assignee => assignee.name)

  // 🕘 Журнал: создание задачи (+ уведомление исполнителям, если их назначили сразу)
  const columnNames = await columnNamesOf(boardId)
  const changes = buildTaskCreatedChanges(row, { columnNames, assigneesAfter: assigneeNames })
  const logId = await recordBoardEvent(actor, {
    boardId,
    taskId: created.id,
    entity: 'task',
    entityId: created.id,
    entityTitle: created.title,
    action: 'created',
    changes
  })

  if (assigneeIds.length > 0) {
    await notifyBoardEvent(
      taskNotifyInput({
        logId,
        type: NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED,
        board: await boardNotifyInfo(boardId),
        task: { id: created.id, title: created.title },
        actor,
        columnName: columnNameOf(columnNames, input.columnId),
        due: { to: dates.dueDate },
        assigneeNames,
        audience: assigneeIds.map(userId => ({ userId, reason: 'assignee' as const }))
      })
    )
  }

  notify({ boardId, entity: 'task', action: 'created' })
  return mapTask(row, assignees)
}

export async function updateTask(
  taskId: number,
  input: BoardTaskUpdateInput,
  actor: BoardActor
): Promise<BoardTaskDto> {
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

  // Исполнители ДО изменения — для diff'а журнала и уведомления «назначена задача»
  const assigneesBefore = assigneeIds !== undefined ? await repo.selectAssigneesByTask(taskId) : []

  const inputColumnId = input.columnId
  let columnChanged = false
  let wasDone = Boolean(current.completedDate)
  let targetDone = false

  if (inputColumnId !== undefined && inputColumnId !== current.columnId) {
    columnChanged = true
    await requireColumnInBoard(current.boardId, inputColumnId)
    // Запоминаем прежнее место: «Вернуть» должен возвращать задачу туда, где она стояла
    if (current.columnId !== null) {
      const before = await repo.selectTasksByBoard(current.boardId)
      rememberTaskPlace(taskId, {
        boardId: current.boardId,
        columnId: current.columnId,
        index: placeIndexInColumn(before, taskId)
      })
      wasDone = wasDone || (await isDoneColumn(current.columnId))
    }
    patch.columnId = inputColumnId
    // Перенос в другую колонку — в начало списка
    patch.order = await nextTaskOrderTop(inputColumnId)
    // completedDate — по типу колонки (kind === 'done')
    targetDone = await isDoneColumn(inputColumnId)
    patch.completedDate = targetDone ? current.completedDate ?? nowMysql() : null
  }

  const row = await repo.updateTaskById(taskId, patch)
  if (!row) notFound('Задача не найдена')

  if (assigneeIds !== undefined) await repo.replaceTaskAssignees(taskId, assigneeIds)

  const assignees = await repo.selectAssigneesByTask(taskId)

  // 🕘 Журнал: только фактические изменения (пустой diff → ни записи, ни уведомлений)
  const columnNames = await columnNamesOf(current.boardId)
  const changes = buildTaskChanges(current, row, {
    columnNames,
    compareAssignees: assigneeIds !== undefined,
    assigneesBefore: assigneesBefore.map(assignee => assignee.name),
    assigneesAfter: assignees.map(assignee => assignee.name)
  })

  if (changes.length === 0) {
    notify({ boardId: current.boardId, entity: 'task', action: 'updated' })
    return mapTask(row, assignees, await taskSubscriptionFlag(taskId, actor.id))
  }

  const addedAssigneeIds =
    assigneeIds !== undefined
      ? assigneeIds.filter(id => !assigneesBefore.some(before => Number(before.id) === Number(id)))
      : []

  const dueChanged = normalizeBoardDayKey(current.dueDate) !== normalizeBoardDayKey(row.dueDate)

  let action: BoardLogAction = 'updated'
  if (columnChanged) action = resolveColumnAction(wasDone, targetDone)
  else if (changes.some(change => change.field === 'assignees')) action = 'assigned'

  const logId = await recordBoardEvent(actor, {
    boardId: current.boardId,
    taskId,
    entity: 'task',
    entityId: taskId,
    entityTitle: row.title,
    action,
    changes
  })

  const notifyBase = {
    logId,
    board: await boardNotifyInfo(current.boardId),
    task: { id: taskId, title: row.title },
    actor,
    columnName: columnNameOf(columnNames, row.columnId),
    assigneeNames: assignees.map(assignee => assignee.name)
  }

  // 1) Назначение — адресно новым исполнителям (не всей аудитории)
  if (addedAssigneeIds.length > 0) {
    await notifyBoardEvent(
      taskNotifyInput({
        ...notifyBase,
        type: NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED,
        due: { to: row.dueDate },
        audience: addedAssigneeIds.map(userId => ({ userId, reason: 'assignee' as const }))
      })
    )
  }

  // 2) Завершение / возврат в работу (переносы между обычными колонками не уведомляем)
  if (columnChanged && action === 'completed') {
    await notifyBoardEvent(
      taskNotifyInput({
        ...notifyBase,
        type: NOTIFICATION_TYPES.BOARD_TASK_COMPLETED,
        due: { to: row.dueDate }
      })
    )
  } else if (columnChanged && action === 'reopened') {
    await notifyBoardEvent(
      taskNotifyInput({ ...notifyBase, type: NOTIFICATION_TYPES.BOARD_TASK_RETURNED })
    )
  }

  // 3) Смена срока
  if (dueChanged) {
    await notifyBoardEvent(
      taskNotifyInput({
        ...notifyBase,
        type: NOTIFICATION_TYPES.BOARD_TASK_DUE_CHANGED,
        due: { from: current.dueDate, to: row.dueDate }
      })
    )
  }

  notify({ boardId: current.boardId, entity: 'task', action: 'updated' })
  return mapTask(row, assignees, await taskSubscriptionFlag(taskId, actor.id))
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
export async function restoreTaskPlace(taskId: number, actor: BoardActor): Promise<BoardTaskDto> {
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

  // 🕘 Журнал: возврат на прежнее место (задача была завершена → «reopened»/«moved»)
  const columnNames = await columnNamesOf(current.boardId)
  const changes = buildTaskChanges(current, row, { columnNames })
  if (changes.length > 0) {
    const action: BoardLogAction = resolveColumnAction(true, column.kind === 'done')
    const logId = await recordBoardEvent(actor, {
      boardId: current.boardId,
      taskId,
      entity: 'task',
      entityId: taskId,
      entityTitle: row.title,
      action,
      changes
    })
    if (action === 'reopened') {
      await notifyBoardEvent(
        taskNotifyInput({
          logId,
          type: NOTIFICATION_TYPES.BOARD_TASK_RETURNED,
          board: await boardNotifyInfo(current.boardId),
          task: { id: taskId, title: row.title },
          actor,
          columnName: columnNameOf(columnNames, row.columnId),
          assigneeNames: assignees.map(assignee => assignee.name)
        })
      )
    }
  }

  notify({ boardId: current.boardId, entity: 'task', action: 'updated' })
  return mapTask(row, assignees, await taskSubscriptionFlag(taskId, actor.id))
}

export async function deleteTask(taskId: number, actor: BoardActor): Promise<void> {
  const task = await requireTask(taskId)
  const assignees = await repo.selectAssigneesByTask(taskId)
  const columnNames = await columnNamesOf(task.boardId)
  const columnName = columnNameOf(columnNames, task.columnId)

  // Аудиторию уведомления собираем ДО удаления: после него провайдеры по taskId пусты
  const audience = await collectBoardAudience({
    boardId: task.boardId,
    taskId,
    actorId: actor.id,
    type: NOTIFICATION_TYPES.BOARD_TASK_DELETED
  })

  await repo.deleteTaskById(taskId)
  forgetTaskPlace(taskId)

  // 🕘 Журнал: запись живёт после удаления задачи (название — в снимке entityTitle)
  const logId = await recordBoardEvent(actor, {
    boardId: task.boardId,
    taskId: null,
    entity: 'task',
    entityId: taskId,
    entityTitle: task.title,
    action: 'deleted',
    changes: buildTaskDeletedChanges(task, { columnNames })
  })

  await notifyBoardEvent(
    taskNotifyInput({
      logId,
      type: NOTIFICATION_TYPES.BOARD_TASK_DELETED,
      board: await boardNotifyInfo(task.boardId),
      task: { id: taskId, title: task.title },
      actor,
      columnName,
      assigneeNames: assignees.map(assignee => assignee.name),
      audience
    })
  )

  notify({ boardId: task.boardId, entity: 'task', action: 'deleted' })
}

export async function reorderTasks(
  boardId: number,
  input: BoardTaskReorderInput,
  actor: BoardActor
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
  const isDoneCached = async (columnId: number | null): Promise<boolean> => {
    if (columnId == null) return false
    let done = doneByColumn.get(columnId)
    if (done === undefined) {
      done = await isDoneColumn(columnId)
      doneByColumn.set(columnId, done)
    }
    return done
  }

  for (const item of input.items) {
    const done = await isDoneCached(item.columnId)
    const ref = refMap.get(item.id)
    if (!ref) continue
    if (done && !ref.completedDate) {
      await repo.updateTaskById(item.id, { completedDate: nowMysql() })
    } else if (!done && ref.completedDate) {
      await repo.updateTaskById(item.id, { completedDate: null })
    }
  }

  // 🕘 Журнал и 🔔 уведомления — ТОЛЬКО по реальным переносам между колонками.
  // Перестановка задач внутри колонки — шум: не пишем и не уведомляем.
  if (movedAcrossColumns.length > 0) {
    const columnNames = await columnNamesOf(boardId)
    const board = await boardNotifyInfo(boardId)

    for (const item of input.items) {
      const ref = refMap.get(item.id)
      if (!ref || ref.columnId === item.columnId) continue

      const targetDone = await isDoneCached(item.columnId)
      const fromDone = Boolean(ref.completedDate) || (await isDoneCached(ref.columnId))
      const action = resolveColumnAction(fromDone, targetDone)
      const targetColumnName = columnNameOf(columnNames, item.columnId)

      const logId = await recordBoardEvent(actor, {
        boardId,
        taskId: ref.id,
        entity: 'task',
        entityId: ref.id,
        entityTitle: ref.title,
        action,
        changes: [
          {
            field: 'column',
            from: columnNameOf(columnNames, ref.columnId),
            to: targetColumnName
          }
        ]
      })

      if (action === 'completed') {
        await notifyBoardEvent(
          taskNotifyInput({
            logId,
            type: NOTIFICATION_TYPES.BOARD_TASK_COMPLETED,
            board,
            task: { id: ref.id, title: ref.title },
            actor,
            columnName: targetColumnName
          })
        )
      } else if (action === 'reopened') {
        await notifyBoardEvent(
          taskNotifyInput({
            logId,
            type: NOTIFICATION_TYPES.BOARD_TASK_RETURNED,
            board,
            task: { id: ref.id, title: ref.title },
            actor,
            columnName: targetColumnName
          })
        )
      }
    }
  }

  notify({ boardId, entity: 'task', action: 'reordered' })
  return listTasks(boardId, actor.id)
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
  input: BoardSubtaskCreateInput,
  actor: BoardActor
): Promise<BoardSubtaskDto> {
  const task = await requireTask(taskId)
  const order = (await repo.selectMaxSubtaskOrder(taskId)) + 1

  const row = await repo.insertSubtask({
    taskId,
    title: input.title,
    description: input.description ?? null,
    order
  })

  await recordBoardEvent(actor, {
    boardId: task.boardId,
    taskId,
    entity: 'subtask',
    entityId: row.id,
    entityTitle: row.title,
    action: 'created',
    changes: []
  })
  notify({ boardId: task.boardId, entity: 'subtask', action: 'created' })
  return mapSubtask(row)
}

export async function updateSubtask(
  subtaskId: number,
  input: BoardSubtaskUpdateInput,
  actor: BoardActor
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

  const changes = buildSubtaskChanges(current, row)
  if (changes.length > 0) {
    await recordBoardEvent(actor, {
      boardId: task.boardId,
      taskId: current.taskId,
      entity: 'subtask',
      entityId: subtaskId,
      entityTitle: row.title,
      action: 'updated',
      changes
    })
  }
  notify({ boardId: task.boardId, entity: 'subtask', action: 'updated' })
  return mapSubtask(row)
}

export async function deleteSubtask(subtaskId: number, actor: BoardActor): Promise<void> {
  const current = await requireSubtask(subtaskId)
  const task = await requireTask(current.taskId)

  await repo.deleteSubtaskById(subtaskId)

  await recordBoardEvent(actor, {
    boardId: task.boardId,
    taskId: current.taskId,
    entity: 'subtask',
    entityId: subtaskId,
    entityTitle: current.title,
    action: 'deleted',
    changes: [{ field: 'title', from: toBoardLogSnippet(current.title, 255), to: null }]
  })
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
  actor: BoardActor,
  input: BoardCommentCreateInput
): Promise<BoardCommentDto> {
  const task = await requireTask(taskId)

  const row = await repo.insertComment({ taskId, userId: actor.id, comment: input.comment })

  // 👥 Автор комментария автоматически становится подписчиком задачи (source: 'auto').
  // Вызываем до аудитории уведомления, чтобы он получал и дальнейшие события задачи
  // (ошибка автоподписки не ломает создание комментария — ловится внутри).
  await autoSubscribeTaskCommentAuthor(taskId, actor.id)

  const columnNames = await columnNamesOf(task.boardId)
  const logId = await recordBoardEvent(actor, {
    boardId: task.boardId,
    taskId,
    entity: 'comment',
    entityId: row.id,
    entityTitle: task.title,
    action: 'commented',
    changes: buildCommentChanges('created', null, input.comment)
  })

  // 🔔 Новый комментарий — исполнителям и автору задачи (кроме автора комментария)
  await notifyBoardEvent(
    taskNotifyInput({
      logId,
      type: NOTIFICATION_TYPES.BOARD_TASK_COMMENTED,
      board: await boardNotifyInfo(task.boardId),
      task: { id: taskId, title: task.title },
      actor,
      columnName: columnNameOf(columnNames, task.columnId),
      commentSnippet: toBoardLogSnippet(input.comment, 300)
    })
  )

  notify({ boardId: task.boardId, entity: 'comment', action: 'created' })
  return mapComment(row)
}

export async function updateComment(
  commentId: number,
  actor: BoardActor,
  isAdmin: boolean,
  input: BoardCommentCreateInput
): Promise<BoardCommentDto> {
  const current = await requireComment(commentId)
  if (!isAdmin && current.userId !== actor.id) forbidden('Редактировать можно только свой комментарий')

  const task = await requireTask(current.taskId)
  const row = await repo.updateCommentById(commentId, input.comment)
  if (!row) notFound('Комментарий не найден')

  const changes = buildCommentChanges('updated', current.comment, row.comment)
  if (changes.length > 0) {
    await recordBoardEvent(actor, {
      boardId: task.boardId,
      taskId: current.taskId,
      entity: 'comment',
      entityId: commentId,
      entityTitle: task.title,
      action: 'updated',
      changes
    })
  }
  notify({ boardId: task.boardId, entity: 'comment', action: 'updated' })
  return mapComment(row)
}

export async function deleteComment(
  commentId: number,
  actor: BoardActor,
  isAdmin: boolean
): Promise<void> {
  const current = await requireComment(commentId)
  if (!isAdmin && current.userId !== actor.id) forbidden('Удалить можно только свой комментарий')

  const task = await requireTask(current.taskId)
  await repo.deleteCommentById(commentId)

  await recordBoardEvent(actor, {
    boardId: task.boardId,
    taskId: current.taskId,
    entity: 'comment',
    entityId: commentId,
    entityTitle: task.title,
    action: 'deleted',
    changes: buildCommentChanges('deleted', current.comment, null)
  })
  notify({ boardId: task.boardId, entity: 'comment', action: 'deleted' })
}
