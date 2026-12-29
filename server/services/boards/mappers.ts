// server/services/boards/mappers.ts
/**
 * Мапперы «строка БД → DTO» для модуля досок (v2).
 * Все даты приводятся к ISO-строкам, «мусорные» enum-значения — к дефолтам.
 */
import type {
  BoardAssigneeDto,
  BoardColumnDto,
  BoardColumnKind,
  BoardCommentDto,
  BoardDto,
  BoardFolderCategory,
  BoardFolderDto,
  BoardObjectRefDto,
  BoardSubtaskDto,
  BoardTaskDto,
  BoardTaskPriority
} from 'shared/types/boards'
import {
  BOARD_COLUMN_KINDS,
  BOARD_FOLDER_CATEGORIES,
  normalizeBoardTaskPriority
} from 'shared/types/boards'
import { normalizeBoardSettings } from 'shared/utils/boardSettings'

type DateLike = Date | string | null | undefined

/** Дата/строка из БД → ISO-строка (или null) */
export function toIso(value: DateLike): string | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

/** Нормализация типа колонки (неизвестное значение → 'todo') */
export function toColumnKind(value: unknown): BoardColumnKind {
  return BOARD_COLUMN_KINDS.includes(value as BoardColumnKind) ? (value as BoardColumnKind) : 'todo'
}

/** Нормализация приоритета задачи: целое 0..10 (0 — не задан; enum-строка → свой уровень, мусор → 0) */
export function toTaskPriority(value: unknown): BoardTaskPriority {
  return normalizeBoardTaskPriority(value)
}

/** Нормализация категории папки (неизвестное значение → 'general') */
export function toFolderCategory(value: unknown): BoardFolderCategory {
  return BOARD_FOLDER_CATEGORIES.includes(value as BoardFolderCategory)
    ? (value as BoardFolderCategory)
    : 'general'
}

// ============================================
// СТРОКИ (как их отдаёт drizzle)
// ============================================

export interface FolderRow {
  id: number
  name: string
  description: string | null
  category: string | null
  order: number
  createdAt: DateLike
  updatedAt: DateLike
}

export interface BoardRow {
  id: number
  name: string
  description: string | null
  folderId: number
  objectId: number | null
  /** Sparse JSON настроек доски (может отсутствовать/быть мусором — нормализует mapBoard) */
  settings?: unknown
  order: number
  createdAt: DateLike
  updatedAt: DateLike
}

export interface ColumnRow {
  id: number
  boardId: number
  name: string
  kind: string | null
  order: number
  createdAt: DateLike
  updatedAt: DateLike
}

export interface TaskRow {
  id: number
  boardId: number
  columnId: number | null
  title: string
  description: string | null
  priority: number | string | null
  assignedTo: number | null
  startDate: string | null
  dueDate: string | null
  completedDate: string | null
  order: number
  createdBy: number
  createdAt: DateLike
  updatedAt: DateLike
}

export interface AssigneeRow {
  id: number
  name: string
  login: string
  role: string
}

export interface SubtaskRow {
  id: number
  taskId: number
  title: string
  description: string | null
  isCompleted: boolean | number
  completedAt: string | null
  order: number
  createdAt: DateLike
  updatedAt: DateLike
}

export interface CommentRow {
  id: number
  taskId: number
  userId: number
  comment: string
  createdAt: DateLike
  updatedAt: DateLike
  userName?: string | null
  userLogin?: string | null
}

// ============================================
// DTO
// ============================================

export function mapFolder(row: FolderRow, boardsCount?: number): BoardFolderDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    category: toFolderCategory(row.category),
    order: row.order ?? 0,
    ...(boardsCount === undefined ? {} : { boardsCount }),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt)
  }
}

export function mapBoard(
  row: BoardRow,
  object?: BoardObjectRefDto | null,
  subscriberFlags?: { isSubscribed?: boolean; subscribersCount?: number } | null
): BoardDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    folderId: row.folderId,
    objectId: row.objectId ?? null,
    order: row.order ?? 0,
    settings: normalizeBoardSettings(row.settings),
    isSubscribed: subscriberFlags?.isSubscribed === true,
    subscribersCount: Number(subscriberFlags?.subscribersCount) || 0,
    object: object ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt)
  }
}

export function mapColumn(row: ColumnRow): BoardColumnDto {
  return {
    id: row.id,
    boardId: row.boardId,
    name: row.name,
    kind: toColumnKind(row.kind),
    order: row.order ?? 0,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt)
  }
}

/** Исполнитель задачи: строка `users` → DTO */
export function mapAssignee(row: AssigneeRow): BoardAssigneeDto {
  return {
    id: row.id,
    name: row.name ?? '',
    login: row.login ?? '',
    role: row.role ?? ''
  }
}

/**
 * Задача: строка БД → DTO.
 * `assignees` — исполнители из `boards_task_assignees` (порядок назначения);
 * `assignedTo` — зеркало первого исполнителя (для старых клиентов и дашборда);
 * `flags.isSubscribed` — следит ли текущий пользователь за задачей
 * (`board_task_subscribers`, по умолчанию false).
 */
export function mapTask(
  row: TaskRow,
  assignees: AssigneeRow[] = [],
  flags?: { isSubscribed?: boolean } | null
): BoardTaskDto {
  const list = assignees.map(mapAssignee)
  return {
    id: row.id,
    boardId: row.boardId,
    columnId: row.columnId ?? null,
    title: row.title,
    description: row.description ?? null,
    priority: toTaskPriority(row.priority),
    assignedTo: list[0]?.id ?? row.assignedTo ?? null,
    assignees: list,
    isSubscribed: flags?.isSubscribed === true,
    startDate: row.startDate ?? null,
    dueDate: row.dueDate ?? null,
    completedDate: row.completedDate ?? null,
    order: row.order ?? 0,
    createdBy: row.createdBy,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt)
  }
}

export function mapSubtask(row: SubtaskRow): BoardSubtaskDto {
  return {
    id: row.id,
    taskId: row.taskId,
    title: row.title,
    description: row.description ?? null,
    isCompleted: Boolean(row.isCompleted),
    completedAt: row.completedAt ?? null,
    order: row.order ?? 0,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt)
  }
}

export function mapComment(row: CommentRow): BoardCommentDto {
  return {
    id: row.id,
    taskId: row.taskId,
    userId: row.userId,
    comment: row.comment,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    user:
      row.userName != null || row.userLogin != null
        ? {
            id: row.userId,
            name: row.userName ?? '',
            login: row.userLogin ?? ''
          }
        : null
  }
}
