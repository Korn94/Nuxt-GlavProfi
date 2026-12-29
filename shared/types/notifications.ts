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
