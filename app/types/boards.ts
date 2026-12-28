// app/types/boards.ts
// ============================================
// ТИПЫ ДЛЯ ПАПОК ДОСОК
// ============================================
export interface BoardFolder {
  id: number
  name: string
  description?: string | null
  category: 'objects' | 'general'
  order: number
  createdBy: number
  createdAt: string
  updatedAt: string
}

export interface CreateBoardFolderData {
  name: string
  description?: string
  category: 'objects' | 'general'
  order?: number
}

export interface UpdateBoardFolderData {
  name?: string
  description?: string
  category?: 'objects' | 'general'
  order?: number
}

// ============================================
// ТИПЫ ДЛЯ ДОСОК
// ============================================
export interface BoardObject {
  id: number
  name: string
  status: 'active' | 'waiting' | 'completed' | 'canceled'
  address?: string | null
}

export interface Board {
  id: number
  name: string
  description?: string | null
  type?: 'object' | 'general'
  objectId?: number | null
  folderId?: number | null
  order?: number
  createdBy?: number
  createdAt?: string
  updatedAt?: string
  object?: {
    id: number
    name: string
    status: string
    address?: string
  } | null
}

export interface CreateBoardData {
  name: string
  description?: string
  type?: 'object' | 'general'
  objectId?: number
  folderId: number
  order?: number
}

export interface UpdateBoardData {
  name?: string
  description?: string
  type?: 'object' | 'general'
  objectId?: number | null
  folderId?: number | null
  order?: number
}

// ============================================
// ТИПЫ ДЛЯ ТЕГОВ
// ============================================
export interface Tag {
  id: number
  name: string
  color: string
  createdAt?: string
}

// ============================================
// ТИПЫ ДЛЯ ПОДЗАДАЧ
// ============================================
/**
 * Подзадача для хранения в store (flat-структура)
 * ⛔ Не содержит вложенных subtasks - они строятся на клиенте
 */
export interface Subtask {
  id: number
  taskId: number
  parentId: number | null
  title: string
  description: string | null
  isCompleted: boolean
  completedAt: string | null
  order: number
  createdAt: string
  updatedAt: string
}

/**
 * Подзадача для отображения в UI (древовидная структура)
 * ✅ Содержит children для рекурсивного отображения
 */
export interface SubtaskTree extends Subtask {
  children: SubtaskTree[]
  depth?: number // Уровень вложенности (0-4, макс 5 уровней)
}

/**
 * Данные для создания подзадачи
 */
export interface CreateSubtaskData {
  title: string
  description?: string | null
  parentId?: number | null
  order?: number
}

/**
 * Данные для обновления подзадачи
 */
export interface UpdateSubtaskData {
  title?: string
  description?: string | null
  parentId?: number | null
  order?: number
  isCompleted?: boolean
}

/**
 * Статистика подзадач
 */
export interface SubtaskStats {
  total: number
  completed: number
  progress: number // 0-100
}

// ============================================
// ТИПЫ ДЛЯ КОММЕНТАРИЕВ
// ============================================
export interface Comment {
  id: number
  taskId: number
  userId: number
  comment: string
  parentId?: number | null
  createdAt: string
  updatedAt: string
  user?: {
    id: number
    name: string
    login: string
  } | null
  replies?: Comment[]
}

// ============================================
// ТИПЫ ДЛЯ ВЛОЖЕНИЙ
// ============================================
export interface Attachment {
  id: number
  taskId: number
  fileUrl: string
  fileType: 'image' | 'document' | 'video' | 'other'
  fileName: string
  fileSize: number
  uploadedBy: number
  createdAt: string
  uploadedByUser?: {
    id: number
    name: string
    login: string
  } | null
}

// ============================================
// ✅ ТИПЫ ДЛЯ КОЛОНОК ДОСКИ (КАСТОМНЫЕ)
// ============================================
/**
 * Колонка доски (хранится в БД)
 */
export interface BoardColumn {
  id: number
  boardId: number
  name: string
  order: number
  createdAt: string
  updatedAt: string
}

/**
 * Данные для создания колонки
 */
export interface CreateBoardColumnData {
  name: string
  order?: number
}

/**
 * Данные для обновления колонки
 */
export interface UpdateBoardColumnData {
  name?: string
  order?: number
}

/**
 * Колонка с дополнительными данными для UI
 */
export interface BoardColumnExtended extends BoardColumn {
  tasksCount?: number
  isCollapsed?: boolean
}

// ============================================
// ТИПЫ ДЛЯ ЗАДАЧ
// ============================================
export interface Task {
  id: number
  boardId: number
  title: string
  description?: string | null
  status: 'todo' | 'in_progress' | 'review' | 'done' | 'blocked' | 'cancelled'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  assignedTo?: number | null
  dueDate?: string | null
  completedDate?: string | null
  order: number
  createdBy: number
  createdAt: string
  updatedAt: string
  // ⛔ subtasks больше не хранятся в Task - они в отдельном store
  subtasks?: SubtaskTree[] // Только для UI, не для хранения
  tags?: Tag[]
  attachments?: Attachment[]
  comments?: Comment[]
  // ✅ Добавлено для работы с кастомными колонками
  columnId?: number | null
}

export interface CreateTaskData {
  title: string
  description?: string
  status?: 'todo' | 'in_progress' | 'review' | 'done' | 'blocked' | 'cancelled'
  priority?: 'low' | 'medium' | 'high' | 'urgent'
  assignedTo?: number | null
  dueDate?: string | null
  order?: number
  tags?: number[]
  // ✅ Добавлено для работы с кастомными колонками
  columnId?: number
}

export interface UpdateTaskData {
  title?: string
  description?: string
  status?: 'todo' | 'in_progress' | 'review' | 'done' | 'blocked' | 'cancelled'
  priority?: 'low' | 'medium' | 'high' | 'urgent'
  assignedTo?: number | null
  dueDate?: string | null
  order?: number
  tags?: number[]
  // ✅ Добавлено для работы с кастомными колонками
  columnId?: number
}

// ============================================
// ✅ ТИПЫ ДЛЯ ОТВЕТОВ API — КОЛОНКИ
// ============================================
/**
 * Ответ на создание колонки
 */
export interface CreateColumnResponse {
  success: boolean
  column: BoardColumn
}

/**
 * Ответ на обновление колонки
 */
export interface UpdateColumnResponse {
  success: boolean
  column: BoardColumn
}

/**
 * Ответ на удаление колонки
 */
export interface DeleteColumnResponse {
  success: boolean
  message: string
  columnId: number
  boardId: number
  deletedTasksCount?: number
}

/**
 * Ответ на изменение порядка колонок
 */
export interface ReorderColumnsResponse {
  success: boolean
  message: string
  boardId: number
  updated: number
}

export interface CreateFolderForm {
  name: string
  description: string
  category: 'objects' | 'general'
  firstBoard: {
    name: string
    description: string
    type: 'object' | 'general'
    objectId: number | null
  }
}

// ============================================
// КОНСТАНТЫ ДЛЯ ПОДЗАДАЧ
// ============================================
/**
 * Максимальная глубина вложенности подзадач
 * 0 = корневой уровень, 4 = максимальный уровень (всего 5 уровней)
 */
export const MAX_SUBTASK_DEPTH = 4
