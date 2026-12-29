// shared/types/boards.ts
/**
 * 📋 Контракт модуля «Доски задач» (v2): папки → доски → колонки → задачи.
 *
 * Единственный источник истины для сервера и клиента:
 * - DTO (что отдаёт API)
 * - zod-схемы входа (что принимает API)
 * - realtime-контракт (`board:changed`) и имена комнат `board:{id}`
 *
 * Модель (v2):
 * - положение задачи определяется ТОЛЬКО `columnId` (поля `status` нет);
 * - у колонки есть тип `kind`: 'todo' | 'doing' | 'done' (по нему считаются
 *   «открытые»/«завершённые» задачи, в т.ч. в сводке дашборда);
 * - подзадачи — плоские (одного уровня, без `parentId`);
 * - приоритет задачи — целое число 0..10, где 0 — «приоритет не задан» (значение по
 *   умолчанию при создании), см. `BoardTaskPrioritySchema`;
 * - теги и вложения в v2 не входят; журнал изменений доски — отдельный модуль
 *   (таблица `boards_log`, контракт `shared/types/boardLog.ts`);
 * - индивидуальные настройки доски (`BoardDto.settings`) — отдельный реестр
 *   `shared/types/boardSettings.ts` (в БД — sparse JSON в `boards.settings`).
 *
 * Импорт:
 *   import { BoardColumnKindSchema, getBoardRoomName, type BoardChangedPayload } from 'shared/types/boards'
 */
import { z } from 'zod'
import {
  BOARD_TASK_DATE_RANGE_ERROR,
  getBoardTaskDateError,
  normalizeBoardDayKey
} from '../utils/boardTaskDates'
import type { BoardSettings } from './boardSettings'

// ============================================
// 🎯 ПЕРЕЧИСЛЕНИЯ
// ============================================

/** Тип колонки: начальная / в работе / завершающая */
export const BOARD_COLUMN_KINDS = ['todo', 'doing', 'done'] as const
export const BoardColumnKindSchema = z.enum(BOARD_COLUMN_KINDS)
export type BoardColumnKind = z.infer<typeof BoardColumnKindSchema>

/** Подписи типов колонки (журнал изменений, подсказки в UI) */
export const BOARD_COLUMN_KIND_LABELS: Record<BoardColumnKind, string> = {
  todo: 'Начальная',
  doing: 'В работе',
  done: 'Завершающая'
}

/** Подпись типа колонки (неизвестное значение → подпись 'todo') */
export function getBoardColumnKindLabel(value: unknown): string {
  const kind = BOARD_COLUMN_KINDS.includes(value as BoardColumnKind)
    ? (value as BoardColumnKind)
    : 'todo'
  return BOARD_COLUMN_KIND_LABELS[kind]
}

// ============================================
// 🎚️ ПРИОРИТЕТ ЗАДАЧИ (шкала 0–10, 0 — не задан)
// ============================================

/** Приоритет не задан (позиция 0 шкалы — «нет приоритета») */
export const BOARD_TASK_PRIORITY_NONE = 0
/** Минимальный «зажжённый» приоритет задачи (1 — самый низкий) */
export const BOARD_TASK_PRIORITY_MIN = 1
/** Максимальный приоритет задачи (10 — самый высокий) */
export const BOARD_TASK_PRIORITY_MAX = 10
/** Приоритет по умолчанию при создании — «не задан» (0) */
export const BOARD_TASK_PRIORITY_DEFAULT = BOARD_TASK_PRIORITY_NONE
/** Количество делений шкалы (10 прямоугольников на карточке / 10 делений у ползунка) */
export const BOARD_TASK_PRIORITY_STEPS = BOARD_TASK_PRIORITY_MAX - BOARD_TASK_PRIORITY_MIN + 1

/** Приоритет задачи: целое число 0..10 (0 — приоритет не задан) */
export const BoardTaskPrioritySchema = z
  .number()
  .int()
  .min(BOARD_TASK_PRIORITY_NONE)
  .max(BOARD_TASK_PRIORITY_MAX)
export type BoardTaskPriority = z.infer<typeof BoardTaskPrioritySchema>

/** Цветовая зона приоритета (используется в UI для подсветки шкалы) */
export const BOARD_TASK_PRIORITY_TONES = ['none', 'low', 'medium', 'high', 'urgent'] as const
export type BoardTaskPriorityTone = (typeof BOARD_TASK_PRIORITY_TONES)[number]

/**
 * Старые enum-значения приоритета (до миграции 0052) → уровень шкалы.
 * Та же раскладка, что и в миграции: low→2, medium→5, high→8, urgent→10.
 */
const LEGACY_PRIORITY_LEVELS: Record<string, BoardTaskPriority> = {
  low: 2,
  medium: 5,
  high: 8,
  urgent: 10
}

/**
 * Нормализация приоритета: число приводится к целому 0..10,
 * старое enum-значение — к своему уровню, мусор → «не задан» (0)
 */
export function normalizeBoardTaskPriority(value: unknown): BoardTaskPriority {
  if (typeof value === 'string') {
    const legacy = LEGACY_PRIORITY_LEVELS[value.trim().toLowerCase()]
    if (legacy !== undefined) return legacy
  }
  const raw = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return BOARD_TASK_PRIORITY_DEFAULT
  const level = Math.round(raw)
  if (level < BOARD_TASK_PRIORITY_NONE) return BOARD_TASK_PRIORITY_NONE
  if (level > BOARD_TASK_PRIORITY_MAX) return BOARD_TASK_PRIORITY_MAX
  return level
}

/** Цветовая зона приоритета: 0 — не задан, 1–3 низкий, 4–6 средний, 7–8 высокий, 9–10 критический */
export function getBoardTaskPriorityTone(value: number): BoardTaskPriorityTone {
  const level = normalizeBoardTaskPriority(value)
  if (level === BOARD_TASK_PRIORITY_NONE) return 'none'
  if (level <= 3) return 'low'
  if (level <= 6) return 'medium'
  if (level <= 8) return 'high'
  return 'urgent'
}

const BOARD_TASK_PRIORITY_LABELS: Record<BoardTaskPriorityTone, string> = {
  none: 'Без приоритета',
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  urgent: 'Критический'
}

/** Подпись приоритета по уровню: «Без приоритета» / «Низкий» / «Средний» / «Высокий» / «Критический» */
export function getBoardTaskPriorityLabel(value: number): string {
  return BOARD_TASK_PRIORITY_LABELS[getBoardTaskPriorityTone(value)]
}

/** Задан ли приоритет задачи (0 — «не задан»: шкалу приоритета на карточке не показываем) */
export function hasBoardTaskPriority(value: unknown): boolean {
  return normalizeBoardTaskPriority(value) > BOARD_TASK_PRIORITY_NONE
}

/** Категория папки досок (папки объектов / общие) */
export const BOARD_FOLDER_CATEGORIES = ['objects', 'general'] as const
export const BoardFolderCategorySchema = z.enum(BOARD_FOLDER_CATEGORIES)
export type BoardFolderCategory = z.infer<typeof BoardFolderCategorySchema>

// ============================================
// 👥 ИСПОЛНИТЕЛИ ЗАДАЧИ (несколько на задачу)
// ============================================

/** Максимум исполнителей у одной задачи */
export const BOARD_TASK_ASSIGNEES_MAX = 10

// ============================================
// 📦 DTO (ответы API)
// ============================================

export interface BoardFolderDto {
  id: number
  name: string
  description: string | null
  category: BoardFolderCategory
  order: number
  /** Количество досок в папке (для карточки папки) */
  boardsCount?: number
  createdAt: string | null
  updatedAt: string | null
}

export interface BoardObjectRefDto {
  id: number
  name: string
  status: string
  address: string | null
}

export interface BoardDto {
  id: number
  name: string
  description: string | null
  folderId: number
  /** Привязка к объекту (доски в папках категории `objects`) */
  objectId: number | null
  order: number
  /** Индивидуальные настройки доски (эффективные: дефолты + переопределения) */
  settings: BoardSettings
  /** Подписан ли ТЕКУЩИЙ пользователь на события доски (колокольчик в шапке) */
  isSubscribed: boolean
  /** Сколько пользователей подписано на доску (для настроек доски) */
  subscribersCount: number
  object?: BoardObjectRefDto | null
  createdAt: string | null
  updatedAt: string | null
}

export interface BoardColumnDto {
  id: number
  boardId: number
  name: string
  kind: BoardColumnKind
  order: number
  createdAt: string | null
  updatedAt: string | null
}

/** Исполнитель задачи (краткая карточка пользователя для UI) */
export interface BoardAssigneeDto {
  id: number
  name: string
  login: string
  role: string
}

export interface BoardTaskDto {
  id: number
  boardId: number
  /** Единственный источник истины положения задачи на доске */
  columnId: number | null
  title: string
  description: string | null
  /** Приоритет по шкале 0..10: целое 0..10, 0 — приоритет не задан */
  priority: BoardTaskPriority
  /** @deprecated Зеркало первого исполнителя (`assignees[0]?.id ?? null`) — для обратной совместимости */
  assignedTo: number | null
  /** Исполнители задачи (до `BOARD_TASK_ASSIGNEES_MAX` пользователей) */
  assignees: BoardAssigneeDto[]
  /** Следит ли ТЕКУЩИЙ пользователь за задачей (колокольчик в карточке задачи) */
  isSubscribed: boolean
  /** Дата начала задачи */
  startDate: string | null
  dueDate: string | null
  completedDate: string | null
  order: number
  createdBy: number
  createdAt: string | null
  updatedAt: string | null
}

/** Подзадача — плоская (одного уровня) */
export interface BoardSubtaskDto {
  id: number
  taskId: number
  title: string
  description: string | null
  isCompleted: boolean
  completedAt: string | null
  order: number
  createdAt: string | null
  updatedAt: string | null
}

export interface BoardCommentAuthorDto {
  id: number
  name: string
  login: string
}

export interface BoardCommentDto {
  id: number
  taskId: number
  userId: number
  comment: string
  createdAt: string | null
  updatedAt: string | null
  user?: BoardCommentAuthorDto | null
}

/** Задача с подзадачами (элемент агрегата доски) */
export interface BoardTaskWithSubtasksDto extends BoardTaskDto {
  subtasks: BoardSubtaskDto[]
}

/**
 * Агрегат доски для страницы канбана: доска + колонки + задачи с подзадачами.
 * Отдаётся одним запросом (4 выборки без N+1).
 */
export interface BoardSnapshotDto {
  board: BoardDto
  columns: BoardColumnDto[]
  tasks: BoardTaskWithSubtasksDto[]
}

// ============================================
// ✍️ ZOD-СХЕМЫ ВХОДА (тело запросов)
// ============================================

const IdSchema = z.number().int().positive()
const OrderSchema = z.number().int().min(0)

/** Создание/обновление папки досок */
export const BoardFolderCreateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(2000).nullish(),
  category: BoardFolderCategorySchema.default('general')
})
export const BoardFolderUpdateSchema = BoardFolderCreateSchema.partial()
export type BoardFolderCreateInput = z.infer<typeof BoardFolderCreateSchema>
export type BoardFolderUpdateInput = z.infer<typeof BoardFolderUpdateSchema>

/** Создание/обновление доски */
export const BoardCreateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(2000).nullish(),
  folderId: IdSchema,
  objectId: IdSchema.nullish()
})
export const BoardUpdateSchema = BoardCreateSchema.partial()
export type BoardCreateInput = z.infer<typeof BoardCreateSchema>
export type BoardUpdateInput = z.infer<typeof BoardUpdateSchema>

/** Создание/обновление колонки */
export const BoardColumnCreateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  kind: BoardColumnKindSchema.default('todo'),
  order: OrderSchema.optional()
})
export const BoardColumnUpdateSchema = BoardColumnCreateSchema.partial()
export type BoardColumnCreateInput = z.infer<typeof BoardColumnCreateSchema>
export type BoardColumnUpdateInput = z.infer<typeof BoardColumnUpdateSchema>

/**
 * Дата задачи: календарный день 'YYYY-MM-DD' (по МСК).
 * Принимаем и полный datetime ('2026-01-12 00:00:00') — приводим к дню;
 * пустая строка → null (дата не задана), мусор → ошибка «Некорректная дата».
 */
const BoardTaskDateSchema = z
  .string()
  .trim()
  .max(32)
  .transform(value => (value === '' ? null : normalizeBoardDayKey(value)))
  .refine(value => value === null || value.length > 0, { message: 'Некорректная дата' })

/**
 * Создание/обновление задачи.
 * Базовая схема без сверки дат и без значений по умолчанию: из неё делается `.partial()`
 * для обновления, где вторая дата может прийти из текущей строки БД (сверку делает сервис).
 * ⚠️ Значение по умолчанию для `priority` задаётся ТОЛЬКО в схеме создания: в zod 4
 * `.partial()` не отменяет `.default()`, и частичное обновление без `priority`
 * (например, перенос задачи в другую колонку) сбрасывало бы приоритет.
 */
const BoardTaskBaseSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullish(),
  columnId: IdSchema,
  /** Приоритет 0..10 (0 — не задан) */
  priority: BoardTaskPrioritySchema,
  /**
   * Исполнители задачи: массив ID пользователей (заменяет набор целиком).
   * `null`/пустой массив — снять всех исполнителей; `undefined` — не менять набор.
   */
  assigneeIds: z.array(IdSchema).max(BOARD_TASK_ASSIGNEES_MAX).nullish(),
  /**
   * @deprecated Одиночный исполнитель (старые клиенты). Если `assigneeIds` не передан —
   * трактуется как `[assignedTo]`; `null` — снять всех исполнителей.
   */
  assignedTo: IdSchema.nullish(),
  /** Дата начала задачи ('YYYY-MM-DD'; необязательна) */
  startDate: BoardTaskDateSchema.nullish(),
  /** Срок выполнения ('YYYY-MM-DD'; необязателен, не раньше даты начала) */
  dueDate: BoardTaskDateSchema.nullish()
})

/** Создание задачи: срок не может быть раньше даты начала; приоритет необязателен (0 — не задан) */
export const BoardTaskCreateSchema = BoardTaskBaseSchema.extend({
  priority: BoardTaskPrioritySchema.default(BOARD_TASK_PRIORITY_DEFAULT)
}).refine(
  value => !getBoardTaskDateError(value.startDate, value.dueDate),
  { message: BOARD_TASK_DATE_RANGE_ERROR, path: ['dueDate'] }
)
/** Частичное обновление: сверку «начало ≤ срок» выполняет сервис (по итоговой паре дат) */
export const BoardTaskUpdateSchema = BoardTaskBaseSchema.partial()
export type BoardTaskCreateInput = z.infer<typeof BoardTaskCreateSchema>
export type BoardTaskUpdateInput = z.infer<typeof BoardTaskUpdateSchema>

/** Создание/обновление подзадачи (плоской) */
export const BoardSubtaskCreateSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(2000).nullish()
})
export const BoardSubtaskUpdateSchema = BoardSubtaskCreateSchema.partial().extend({
  isCompleted: z.boolean().optional()
})
export type BoardSubtaskCreateInput = z.infer<typeof BoardSubtaskCreateSchema>
export type BoardSubtaskUpdateInput = z.infer<typeof BoardSubtaskUpdateSchema>

/** Создание/обновление комментария */
export const BoardCommentCreateSchema = z.object({
  comment: z.string().trim().min(1).max(2000)
})
export const BoardCommentUpdateSchema = BoardCommentCreateSchema
export type BoardCommentCreateInput = z.infer<typeof BoardCommentCreateSchema>

/** Перестановка папок досок */
export const BoardFolderReorderSchema = z.object({
  items: z.array(z.object({ id: IdSchema, order: OrderSchema })).min(1).max(200)
})
export type BoardFolderReorderInput = z.infer<typeof BoardFolderReorderSchema>

/** Перестановка колонок */
export const BoardColumnReorderSchema = z.object({
  items: z.array(z.object({ id: IdSchema, order: OrderSchema })).min(1).max(200)
})
export type BoardColumnReorderInput = z.infer<typeof BoardColumnReorderSchema>

/** Перестановка задач (в т.ч. перенос между колонками) */
export const BoardTaskReorderSchema = z.object({
  items: z
    .array(
      z.object({
        id: IdSchema,
        columnId: IdSchema,
        order: OrderSchema
      })
    )
    .min(1)
    .max(500)
})
export type BoardTaskReorderInput = z.infer<typeof BoardTaskReorderSchema>

/** Перестановка подзадач внутри задачи */
export const BoardSubtaskReorderSchema = z.object({
  items: z.array(z.object({ id: IdSchema, order: OrderSchema })).min(1).max(200)
})
export type BoardSubtaskReorderInput = z.infer<typeof BoardSubtaskReorderSchema>

// ============================================
// 📡 REALTIME: одно событие `board:changed`
// ============================================
/**
 * Стратегия «инвалидация → перезапрос» (как `object:changed`):
 * сервер сообщает только «что и по какой доске изменилось»,
 * клиент сам перечитывает нужные GET-эндпоинты (права проверяет сервер).
 */

export const BOARD_REALTIME_ENTITIES = ['folder', 'board', 'column', 'task', 'subtask', 'comment'] as const
export type BoardRealtimeEntity = (typeof BOARD_REALTIME_ENTITIES)[number]

export const BOARD_REALTIME_ACTIONS = ['created', 'updated', 'deleted', 'reordered'] as const
export type BoardRealtimeAction = (typeof BOARD_REALTIME_ACTIONS)[number]

export interface BoardChangedPayload {
  /** Доска, в комнату которой (`board:{boardId}`) уходит событие */
  boardId: number
  entity: BoardRealtimeEntity
  action: BoardRealtimeAction
}

export const BOARD_CHANGED_EVENT = 'board:changed'

// ============================================
// 🚪 КОМНАТЫ
// ============================================

export const BOARD_ROOM_PREFIX = 'board:'

/** Имя комнаты доски: `board:{id}` */
export function getBoardRoomName(boardId: number): string {
  return `${BOARD_ROOM_PREFIX}${boardId}`
}

/** Извлечь boardId из имени комнаты `board:{id}` (иначе null) */
export function parseBoardRoomName(roomName: string): number | null {
  if (!roomName.startsWith(BOARD_ROOM_PREFIX)) return null
  const raw = roomName.slice(BOARD_ROOM_PREFIX.length)
  if (!/^\d+$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

/** Валидна ли форма события `board:changed` (защита клиента от мусора в сокете) */
export function isBoardChangedPayload(payload: unknown): payload is BoardChangedPayload {
  if (!payload || typeof payload !== 'object') return false
  const candidate = payload as Partial<BoardChangedPayload>
  return (
    typeof candidate.boardId === 'number' &&
    Number.isInteger(candidate.boardId) &&
    candidate.boardId > 0 &&
    typeof candidate.entity === 'string' &&
    typeof candidate.action === 'string'
  )
}
