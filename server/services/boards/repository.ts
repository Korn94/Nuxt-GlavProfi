// server/services/boards/repository.ts
/**
 * Доступ к БД для модуля досок (v2).
 *
 * Правила слоя:
 * - только запросы drizzle, без бизнес-логики и без выброса HTTP-ошибок;
 * - батч-выборки вместо N+1;
 * - наружу отдаются строки в форме строк-мапперов (mappers.ts).
 */
import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import { db } from '../../db'
import {
  boardColumns,
  boardFolders,
  boardTaskAssignees,
  boards,
  boardsComments,
  boardsSubtasks,
  boardsTasks,
  objects,
  users
} from '../../db/schema'
import type { BoardObjectRefDto } from 'shared/types/boards'
import type { BoardSettingsPatch } from 'shared/types/boardSettings'
import type { AssigneeRow, BoardRow, ColumnRow, CommentRow, FolderRow, SubtaskRow, TaskRow } from './mappers'

// ============================================
// ПАПКИ ДОСОК
// ============================================

export type FolderWithCount = FolderRow & { boardsCount: number }

const folderColumns = {
  id: boardFolders.id,
  name: boardFolders.name,
  description: boardFolders.description,
  category: boardFolders.category,
  order: boardFolders.order,
  createdAt: boardFolders.createdAt,
  updatedAt: boardFolders.updatedAt,
  boardsCount: sql<number>`(SELECT COUNT(*) FROM boards WHERE boards.folder_id = ${boardFolders.id})`
}

function normalizeFolder(row: FolderRow & { boardsCount: unknown }): FolderWithCount {
  return { ...row, boardsCount: Number(row.boardsCount) || 0 }
}

export async function selectFolders(): Promise<FolderWithCount[]> {
  const rows = await db
    .select(folderColumns)
    .from(boardFolders)
    .orderBy(asc(boardFolders.order), asc(boardFolders.id))
  return rows.map(normalizeFolder)
}

export async function selectFolderById(id: number): Promise<FolderWithCount | null> {
  const [row] = await db
    .select(folderColumns)
    .from(boardFolders)
    .where(eq(boardFolders.id, id))
    .limit(1)
  return row ? normalizeFolder(row) : null
}

export async function selectMaxFolderOrder(): Promise<number> {
  const [row] = await db
    .select({ maxOrder: sql<number>`COALESCE(MAX(${boardFolders.order}), -1)` })
    .from(boardFolders)
  return Number(row?.maxOrder ?? -1)
}

export async function insertFolder(values: {
  name: string
  description: string | null
  category: 'objects' | 'general'
  order: number
  createdBy: number
}): Promise<FolderWithCount> {
  const [result] = await db.insert(boardFolders).values(values)
  const inserted = await selectFolderById(Number((result as any).insertId))
  if (!inserted) throw new Error('Не удалось прочитать созданную папку досок')
  return inserted
}

export async function updateFolderById(
  id: number,
  values: { name?: string; description?: string | null; category?: 'objects' | 'general'; order?: number }
): Promise<FolderWithCount | null> {
  const patch: Record<string, unknown> = {}
  if (values.name !== undefined) patch.name = values.name
  if (values.description !== undefined) patch.description = values.description
  if (values.category !== undefined) patch.category = values.category
  if (values.order !== undefined) patch.order = values.order
  if (Object.keys(patch).length === 0) return selectFolderById(id)

  await db
    .update(boardFolders)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(boardFolders.id, id))
  return selectFolderById(id)
}

export async function deleteFolderById(id: number): Promise<void> {
  // boards.folder_id → ON DELETE CASCADE (доски и их колонки/задачи уходят вместе с папкой)
  await db.delete(boardFolders).where(eq(boardFolders.id, id))
}

export async function updateFoldersOrder(items: Array<{ id: number; order: number }>): Promise<void> {
  if (items.length === 0) return
  await db.transaction(async tx => {
    for (const item of items) {
      await tx
        .update(boardFolders)
        .set({ order: item.order, updatedAt: new Date() })
        .where(eq(boardFolders.id, item.id))
    }
  })
}

// ============================================
// ДОСКИ
// ============================================

export interface BoardWithObject {
  board: BoardRow
  object: BoardObjectRefDto | null
}

const boardJoinColumns = {
  id: boards.id,
  name: boards.name,
  description: boards.description,
  folderId: boards.folderId,
  objectId: boards.objectId,
  settings: boards.settings,
  order: boards.order,
  createdAt: boards.createdAt,
  updatedAt: boards.updatedAt,
  objId: objects.id,
  objName: objects.name,
  objStatus: objects.status,
  objAddress: objects.address
}

function mapBoardJoinRow(row: {
  id: number
  name: string
  description: string | null
  folderId: number
  objectId: number | null
  settings: unknown
  order: number
  createdAt: Date | string | null
  updatedAt: Date | string | null
  objId: number | null
  objName: string | null
  objStatus: string | null
  objAddress: string | null
}): BoardWithObject {
  return {
    board: {
      id: row.id,
      name: row.name,
      description: row.description,
      folderId: row.folderId,
      objectId: row.objectId,
      settings: row.settings,
      order: row.order,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    },
    object:
      row.objId != null
        ? {
            id: row.objId,
            name: row.objName ?? '',
            status: row.objStatus ?? '',
            address: row.objAddress ?? null
          }
        : null
  }
}

export async function selectBoards(folderId?: number): Promise<BoardWithObject[]> {
  const base = db
    .select(boardJoinColumns)
    .from(boards)
    .leftJoin(objects, eq(boards.objectId, objects.id))

  const rows = folderId
    ? await base.where(eq(boards.folderId, folderId)).orderBy(asc(boards.order), asc(boards.id))
    : await base.orderBy(asc(boards.order), asc(boards.id))

  return rows.map(mapBoardJoinRow)
}

export async function selectBoardById(id: number): Promise<BoardWithObject | null> {
  const [row] = await db
    .select(boardJoinColumns)
    .from(boards)
    .leftJoin(objects, eq(boards.objectId, objects.id))
    .where(eq(boards.id, id))
    .limit(1)

  return row ? mapBoardJoinRow(row) : null
}

export async function selectMaxBoardOrder(folderId: number): Promise<number> {
  const [row] = await db
    .select({ maxOrder: sql<number>`COALESCE(MAX(${boards.order}), -1)` })
    .from(boards)
    .where(eq(boards.folderId, folderId))
  return Number(row?.maxOrder ?? -1)
}

export async function insertBoard(values: {
  name: string
  description: string | null
  folderId: number
  objectId: number | null
  order: number
  createdBy: number
}): Promise<BoardWithObject> {
  const [result] = await db.insert(boards).values(values)
  const inserted = await selectBoardById(Number((result as any).insertId))
  if (!inserted) throw new Error('Не удалось прочитать созданную доску')
  return inserted
}

export async function updateBoardById(
  id: number,
  values: { name?: string; description?: string | null; folderId?: number; objectId?: number | null; order?: number }
): Promise<BoardWithObject | null> {
  const patch: Record<string, unknown> = {}
  if (values.name !== undefined) patch.name = values.name
  if (values.description !== undefined) patch.description = values.description
  if (values.folderId !== undefined) patch.folderId = values.folderId
  if (values.objectId !== undefined) patch.objectId = values.objectId
  if (values.order !== undefined) patch.order = values.order
  if (Object.keys(patch).length === 0) return selectBoardById(id)

  await db
    .update(boards)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(boards.id, id))
  return selectBoardById(id)
}

/**
 * Сохранить настройки доски (sparse JSON — только отличия от дефолтов).
 * `null` — сброс к дефолтам (строка настроек не нужна).
 */
export async function updateBoardSettingsById(
  id: number,
  settings: BoardSettingsPatch | null
): Promise<BoardWithObject | null> {
  await db
    .update(boards)
    .set({ settings, updatedAt: new Date() })
    .where(eq(boards.id, id))
  return selectBoardById(id)
}

export async function deleteBoardById(id: number): Promise<void> {
  await db.delete(boards).where(eq(boards.id, id))
}

// ============================================
// КОЛОНКИ ДОСКИ
// ============================================

const columnColumns = {
  id: boardColumns.id,
  boardId: boardColumns.boardId,
  name: boardColumns.name,
  kind: boardColumns.kind,
  order: boardColumns.order,
  createdAt: boardColumns.createdAt,
  updatedAt: boardColumns.updatedAt
}

export async function selectColumnsByBoard(boardId: number): Promise<ColumnRow[]> {
  return db
    .select(columnColumns)
    .from(boardColumns)
    .where(eq(boardColumns.boardId, boardId))
    .orderBy(asc(boardColumns.order), asc(boardColumns.id))
}

export async function selectColumnById(id: number): Promise<ColumnRow | null> {
  const [row] = await db.select(columnColumns).from(boardColumns).where(eq(boardColumns.id, id)).limit(1)
  return row ?? null
}

export async function selectMaxColumnOrder(boardId: number): Promise<number> {
  const [row] = await db
    .select({ maxOrder: sql<number>`COALESCE(MAX(${boardColumns.order}), -1)` })
    .from(boardColumns)
    .where(eq(boardColumns.boardId, boardId))
  return Number(row?.maxOrder ?? -1)
}

export async function insertColumn(values: {
  boardId: number
  name: string
  kind: 'todo' | 'doing' | 'done'
  order: number
}): Promise<ColumnRow> {
  const [result] = await db.insert(boardColumns).values(values)
  const inserted = await selectColumnById(Number((result as any).insertId))
  if (!inserted) throw new Error('Не удалось прочитать созданную колонку')
  return inserted
}

export async function updateColumnById(
  id: number,
  values: { name?: string; kind?: 'todo' | 'doing' | 'done'; order?: number }
): Promise<ColumnRow | null> {
  const patch: Record<string, unknown> = {}
  if (values.name !== undefined) patch.name = values.name
  if (values.kind !== undefined) patch.kind = values.kind
  if (values.order !== undefined) patch.order = values.order
  if (Object.keys(patch).length === 0) return selectColumnById(id)

  await db
    .update(boardColumns)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(boardColumns.id, id))
  return selectColumnById(id)
}

export async function deleteColumnById(id: number): Promise<void> {
  // boards_tasks.column_id → ON DELETE SET NULL (страховка; сервис не даёт удалить колонку с задачами)
  await db.delete(boardColumns).where(eq(boardColumns.id, id))
}

export async function countTasksInColumn(columnId: number): Promise<number> {
  const [row] = await db
    .select({ n: sql<string>`COUNT(*)` })
    .from(boardsTasks)
    .where(eq(boardsTasks.columnId, columnId))
  return Number(row?.n ?? 0)
}

export async function updateColumnsOrder(
  items: Array<{ id: number; order: number }>
): Promise<void> {
  if (items.length === 0) return
  await db.transaction(async tx => {
    for (const item of items) {
      await tx
        .update(boardColumns)
        .set({ order: item.order, updatedAt: new Date() })
        .where(eq(boardColumns.id, item.id))
    }
  })
}

// ============================================
// ЗАДАЧИ
// ============================================

const taskColumns = {
  id: boardsTasks.id,
  boardId: boardsTasks.boardId,
  columnId: boardsTasks.columnId,
  title: boardsTasks.title,
  description: boardsTasks.description,
  priority: boardsTasks.priority,
  assignedTo: boardsTasks.assignedTo,
  startDate: boardsTasks.startDate,
  dueDate: boardsTasks.dueDate,
  completedDate: boardsTasks.completedDate,
  order: boardsTasks.order,
  createdBy: boardsTasks.createdBy,
  createdAt: boardsTasks.createdAt,
  updatedAt: boardsTasks.updatedAt
}

export async function selectTasksByBoard(boardId: number): Promise<TaskRow[]> {
  return db
    .select(taskColumns)
    .from(boardsTasks)
    .where(eq(boardsTasks.boardId, boardId))
    .orderBy(asc(boardsTasks.order), asc(boardsTasks.id))
}

export async function selectTaskById(id: number): Promise<TaskRow | null> {
  const [row] = await db.select(taskColumns).from(boardsTasks).where(eq(boardsTasks.id, id)).limit(1)
  return row ?? null
}

export async function selectTaskRefs(
  ids: number[]
): Promise<
  Array<{
    id: number
    boardId: number
    columnId: number | null
    completedDate: string | null
    title: string
  }>
> {
  if (ids.length === 0) return []
  return db
    .select({
      id: boardsTasks.id,
      boardId: boardsTasks.boardId,
      columnId: boardsTasks.columnId,
      completedDate: boardsTasks.completedDate,
      // Название нужно журналу/уведомлениям при переносе задач (reorderTasks)
      title: boardsTasks.title
    })
    .from(boardsTasks)
    .where(inArray(boardsTasks.id, ids))
}

export async function selectMaxTaskOrder(columnId: number): Promise<number> {
  const [row] = await db
    .select({ maxOrder: sql<number>`COALESCE(MAX(${boardsTasks.order}), -1)` })
    .from(boardsTasks)
    .where(eq(boardsTasks.columnId, columnId))
  return Number(row?.maxOrder ?? -1)
}

/** Минимальный порядок среди задач колонки (null — задач нет) */
export async function selectMinTaskOrder(columnId: number): Promise<number | null> {
  const [row] = await db
    .select({ minOrder: sql<number | null>`MIN(${boardsTasks.order})` })
    .from(boardsTasks)
    .where(eq(boardsTasks.columnId, columnId))
  return row?.minOrder == null ? null : Number(row.minOrder)
}

export async function insertTask(values: {
  boardId: number
  columnId: number
  title: string
  description: string | null
  priority: number
  assignedTo: number | null
  startDate: string | null
  dueDate: string | null
  order: number
  createdBy: number
}): Promise<TaskRow> {
  const [result] = await db.insert(boardsTasks).values(values)
  const inserted = await selectTaskById(Number((result as any).insertId))
  if (!inserted) throw new Error('Не удалось прочитать созданную задачу')
  return inserted
}

export async function updateTaskById(
  id: number,
  values: {
    columnId?: number
    title?: string
    description?: string | null
    priority?: number
    assignedTo?: number | null
    startDate?: string | null
    dueDate?: string | null
    order?: number
    completedDate?: string | null
  }
): Promise<TaskRow | null> {
  const patch: Record<string, unknown> = {}
  if (values.columnId !== undefined) patch.columnId = values.columnId
  if (values.title !== undefined) patch.title = values.title
  if (values.description !== undefined) patch.description = values.description
  if (values.priority !== undefined) patch.priority = values.priority
  if (values.assignedTo !== undefined) patch.assignedTo = values.assignedTo
  if (values.startDate !== undefined) patch.startDate = values.startDate
  if (values.dueDate !== undefined) patch.dueDate = values.dueDate
  if (values.order !== undefined) patch.order = values.order
  if (values.completedDate !== undefined) patch.completedDate = values.completedDate
  if (Object.keys(patch).length === 0) return selectTaskById(id)

  await db
    .update(boardsTasks)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(boardsTasks.id, id))
  return selectTaskById(id)
}

export async function deleteTaskById(id: number): Promise<void> {
  await db.delete(boardsTasks).where(eq(boardsTasks.id, id))
}

export async function updateTasksOrder(
  items: Array<{ id: number; columnId: number; order: number }>
): Promise<void> {
  if (items.length === 0) return
  await db.transaction(async tx => {
    for (const item of items) {
      await tx
        .update(boardsTasks)
        .set({ columnId: item.columnId, order: item.order, updatedAt: new Date() })
        .where(eq(boardsTasks.id, item.id))
    }
  })
}

// ============================================
// ИСПОЛНИТЕЛИ ЗАДАЧ
// ============================================

const assigneeColumns = {
  id: users.id,
  name: users.name,
  login: users.login,
  role: users.role
}

/** Исполнители сразу для набора задач (батч, без N+1) */
export async function selectAssigneesByTasks(taskIds: number[]): Promise<Map<number, AssigneeRow[]>> {
  const result = new Map<number, AssigneeRow[]>()
  if (taskIds.length === 0) return result

  const rows = await db
    .select({ taskId: boardTaskAssignees.taskId, ...assigneeColumns })
    .from(boardTaskAssignees)
    .innerJoin(users, eq(boardTaskAssignees.userId, users.id))
    .where(inArray(boardTaskAssignees.taskId, taskIds))
    .orderBy(asc(boardTaskAssignees.id))

  for (const row of rows) {
    const assignee: AssigneeRow = { id: row.id, name: row.name, login: row.login, role: row.role }
    const list = result.get(row.taskId)
    if (list) list.push(assignee)
    else result.set(row.taskId, [assignee])
  }
  return result
}

/** Исполнители одной задачи */
export async function selectAssigneesByTask(taskId: number): Promise<AssigneeRow[]> {
  return db
    .select(assigneeColumns)
    .from(boardTaskAssignees)
    .innerJoin(users, eq(boardTaskAssignees.userId, users.id))
    .where(eq(boardTaskAssignees.taskId, taskId))
    .orderBy(asc(boardTaskAssignees.id))
}

/** Заменить набор исполнителей задачи (delete + insert одной транзакцией) */
export async function replaceTaskAssignees(taskId: number, userIds: number[]): Promise<void> {
  const unique = [...new Set(userIds)]
  await db.transaction(async tx => {
    await tx.delete(boardTaskAssignees).where(eq(boardTaskAssignees.taskId, taskId))
    if (unique.length === 0) return
    await tx.insert(boardTaskAssignees).values(unique.map(userId => ({ taskId, userId })))
  })
}

/** Кандидаты в исполнители: активные пользователи (не заблокированы, не удалены, не партнёры) */
export async function selectAssignees(): Promise<AssigneeRow[]> {
  return db
    .select(assigneeColumns)
    .from(users)
    .where(and(eq(users.isBlocked, false), isNull(users.deletedAt), ne(users.role, 'partner')))
    .orderBy(asc(users.name), asc(users.id))
}

/** Существующие пользователи по набору ID (валидация исполнителей) */
export async function selectUsersByIds(ids: number[]): Promise<AssigneeRow[]> {
  if (ids.length === 0) return []
  return db.select(assigneeColumns).from(users).where(inArray(users.id, ids))
}

// ============================================
// ПОДЗАДАЧИ (плоские, без parentId)
// ============================================

const subtaskColumns = {
  id: boardsSubtasks.id,
  taskId: boardsSubtasks.taskId,
  title: boardsSubtasks.title,
  description: boardsSubtasks.description,
  isCompleted: boardsSubtasks.isCompleted,
  completedAt: boardsSubtasks.completedAt,
  order: boardsSubtasks.order,
  createdAt: boardsSubtasks.createdAt,
  updatedAt: boardsSubtasks.updatedAt
}

export async function selectSubtasksByTask(taskId: number): Promise<SubtaskRow[]> {
  return db
    .select(subtaskColumns)
    .from(boardsSubtasks)
    .where(eq(boardsSubtasks.taskId, taskId))
    .orderBy(asc(boardsSubtasks.order), asc(boardsSubtasks.id))
}

/** Подзадачи сразу для набора задач (батч, без N+1) */
export async function selectSubtasksByTasks(taskIds: number[]): Promise<Map<number, SubtaskRow[]>> {
  const result = new Map<number, SubtaskRow[]>()
  if (taskIds.length === 0) return result

  const rows = await db
    .select(subtaskColumns)
    .from(boardsSubtasks)
    .where(inArray(boardsSubtasks.taskId, taskIds))
    .orderBy(asc(boardsSubtasks.order), asc(boardsSubtasks.id))

  for (const row of rows) {
    const list = result.get(row.taskId)
    if (list) list.push(row)
    else result.set(row.taskId, [row])
  }
  return result
}

export async function selectSubtaskById(id: number): Promise<SubtaskRow | null> {
  const [row] = await db.select(subtaskColumns).from(boardsSubtasks).where(eq(boardsSubtasks.id, id)).limit(1)
  return row ?? null
}

export async function selectMaxSubtaskOrder(taskId: number): Promise<number> {
  const [row] = await db
    .select({ maxOrder: sql<number>`COALESCE(MAX(${boardsSubtasks.order}), -1)` })
    .from(boardsSubtasks)
    .where(eq(boardsSubtasks.taskId, taskId))
  return Number(row?.maxOrder ?? -1)
}

export async function insertSubtask(values: {
  taskId: number
  title: string
  description: string | null
  order: number
}): Promise<SubtaskRow> {
  const [result] = await db.insert(boardsSubtasks).values(values)
  const inserted = await selectSubtaskById(Number((result as any).insertId))
  if (!inserted) throw new Error('Не удалось прочитать созданную подзадачу')
  return inserted
}

export async function updateSubtaskById(
  id: number,
  values: {
    title?: string
    description?: string | null
    isCompleted?: boolean
    completedAt?: string | null
    order?: number
  }
): Promise<SubtaskRow | null> {
  const patch: Record<string, unknown> = {}
  if (values.title !== undefined) patch.title = values.title
  if (values.description !== undefined) patch.description = values.description
  if (values.isCompleted !== undefined) patch.isCompleted = values.isCompleted
  if (values.completedAt !== undefined) patch.completedAt = values.completedAt
  if (values.order !== undefined) patch.order = values.order
  if (Object.keys(patch).length === 0) return selectSubtaskById(id)

  await db
    .update(boardsSubtasks)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(boardsSubtasks.id, id))
  return selectSubtaskById(id)
}

export async function deleteSubtaskById(id: number): Promise<void> {
  await db.delete(boardsSubtasks).where(eq(boardsSubtasks.id, id))
}

export async function updateSubtasksOrder(items: Array<{ id: number; order: number }>): Promise<void> {
  if (items.length === 0) return
  await db.transaction(async tx => {
    for (const item of items) {
      await tx
        .update(boardsSubtasks)
        .set({ order: item.order, updatedAt: new Date() })
        .where(eq(boardsSubtasks.id, item.id))
    }
  })
}

// ============================================
// КОММЕНТАРИИ
// ============================================

const commentColumns = {
  id: boardsComments.id,
  taskId: boardsComments.taskId,
  userId: boardsComments.userId,
  comment: boardsComments.comment,
  createdAt: boardsComments.createdAt,
  updatedAt: boardsComments.updatedAt,
  userName: users.name,
  userLogin: users.login
}

export async function selectCommentsByTask(taskId: number): Promise<CommentRow[]> {
  return db
    .select(commentColumns)
    .from(boardsComments)
    .leftJoin(users, eq(boardsComments.userId, users.id))
    .where(eq(boardsComments.taskId, taskId))
    .orderBy(asc(boardsComments.id))
}

export async function selectCommentById(id: number): Promise<CommentRow | null> {
  const [row] = await db
    .select(commentColumns)
    .from(boardsComments)
    .leftJoin(users, eq(boardsComments.userId, users.id))
    .where(eq(boardsComments.id, id))
    .limit(1)
  return row ?? null
}

export async function insertComment(values: {
  taskId: number
  userId: number
  comment: string
}): Promise<CommentRow> {
  const [result] = await db.insert(boardsComments).values(values)
  const inserted = await selectCommentById(Number((result as any).insertId))
  if (!inserted) throw new Error('Не удалось прочитать созданный комментарий')
  return inserted
}

export async function updateCommentById(id: number, comment: string): Promise<CommentRow | null> {
  await db
    .update(boardsComments)
    .set({ comment, updatedAt: new Date() })
    .where(eq(boardsComments.id, id))
  return selectCommentById(id)
}

export async function deleteCommentById(id: number): Promise<void> {
  await db.delete(boardsComments).where(eq(boardsComments.id, id))
}

// ============================================
// ПРОЧЕЕ
// ============================================

/** Существует ли объект (для валидации привязки доски к объекту) */
export async function selectObjectExists(id: number): Promise<boolean> {
  const [row] = await db.select({ id: objects.id }).from(objects).where(eq(objects.id, id)).limit(1)
  return Boolean(row)
}
