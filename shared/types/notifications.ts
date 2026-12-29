// shared/types/notifications.ts
/**
 * 🔔 Типы центра уведомлений кабинета (таблица user_notifications).
 *
 * Уведомление — самостоятельная запись с копией нужных полей события
 * (payload), а не «вид» на сырые события аналитики (site_visitor_events).
 * Так «прочитано» (read_at) работает одинаково для всех категорий,
 * а сырые данные остаются нетронутыми.
 */
import { z } from 'zod'
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from '../constants/notifications'

/** Категория уведомления (zod-схема для валидации query/body) */
export const NotificationCategorySchema = z.enum(NOTIFICATION_CATEGORIES)

/** Значения payload: только примитивы (JSON-колонка) */
export type NotificationPayloadValue = string | number | boolean | null
export type NotificationPayload = Record<string, NotificationPayloadValue>

/** Уведомление в ответах API */
export interface NotificationDto {
  id: number
  category: NotificationCategory
  /** Тип события, см. NOTIFICATION_TYPES */
  type: string
  title: string
  body: string | null
  /** Внутренний путь кабинета для кнопки «Перейти» (если есть) */
  link: string | null
  /** Снимок данных события (имя, телефон, форма, страница… ) */
  payload: NotificationPayload | null
  /** Мягкая ссылка на источник (например site_visitor_event) */
  sourceType: string | null
  sourceId: string | null
  createdAt: string
  readAt: string | null
}

/** Счётчики непрочитанных: всего и по категориям */
export interface NotificationUnreadCounts {
  all: number
  byCategory: Record<NotificationCategory, number>
}

/** GET /api/notifications */
export interface NotificationListResponse {
  items: NotificationDto[]
  total: number
  unread: NotificationUnreadCounts
}

/** POST /api/notifications/[id]/read */
export interface NotificationReadResponse {
  item: NotificationDto
  unread: NotificationUnreadCounts
}

/** POST /api/notifications/read-all */
export interface NotificationReadAllResponse {
  updated: number
  unread: NotificationUnreadCounts
}

// ============================================
// ⚙️ НАСТРОЙКИ УВЕДОМЛЕНИЙ (user_notification_prefs)
// ============================================

/**
 * Область действия настройки:
 * - `global` — все уведомления пользователя;
 * - `board:<id>` — только доска (задел: настройки уровня доски);
 * - `task:<id>` — только задача (задел: подписка/настройки задачи).
 * Разрешение конфликтов — `shared/utils/notificationPrefs.ts`.
 */
export type NotificationScope = string

/** Настройка пользователя: включён ли тип (или вся категория при `type === '*'`) */
export interface NotificationPrefDto {
  id: number
  scope: NotificationScope
  category: NotificationCategory
  /** Конкретный тип уведомления или `'*'` — вся категория */
  type: string
  enabled: boolean
}

/** GET /api/notifications/prefs */
export interface NotificationPrefsResponse {
  items: NotificationPrefDto[]
}

/** Обновление одной настройки (PUT /api/notifications/prefs) */
export interface NotificationPrefUpdateInput {
  scope?: NotificationScope
  category: NotificationCategory
  type?: string
  enabled: boolean
}

/** Допустимые формы scope: 'global' | 'board:<id>' | 'task:<id>' */
export const NOTIFICATION_SCOPE_RE = /^(global|(?:board|task):[1-9]\d{0,9})$/

export const NotificationScopeSchema = z
  .string()
  .trim()
  .max(32)
  .refine(value => NOTIFICATION_SCOPE_RE.test(value), { message: 'Некорректная область настройки' })

/** Тело PUT /api/notifications/prefs */
export const NotificationPrefUpdateSchema = z.object({
  scope: NotificationScopeSchema.optional(),
  category: NotificationCategorySchema,
  type: z.string().trim().min(1).max(64).optional(),
  enabled: z.boolean()
})
