// shared/types/boardSubscriptions.ts
/**
 * 👥 Подписки на доски задач (таблица `board_subscribers`) — DTO и zod-схемы API.
 *
 * Подписка = пользователь «следит» за доской: получает её события
 * (комментарии, завершение/возврат задачи, смена срока) помимо персональных
 * (исполнитель / автор задачи). Ставится колокольчиком в шапке доски
 * (`PUT /api/boards/:id/subscription`) или в настройках доски
 * (`POST/DELETE /api/boards/:id/subscribers`, право `boards:edit`).
 *
 * ⚠️ Подписка и настройки уведомлений — разное:
 * - `board_subscribers` — членство (кому слать события доски);
 * - `user_notification_prefs` scope `board:<id>` — тонкая настройка типов
 *   уведомлений по конкретной доске (`shared/utils/notificationPrefs.ts`).
 *
 * 🎯 Подписки на ЗАДАЧИ (`board_task_subscribers`, миграция 0060) — тот же
 * принцип, но на уровне задачи: колокольчик в карточке задачи
 * (`PUT /api/boards/tasks/:id/subscription`), список в настройках задачи
 * (`POST/DELETE /api/boards/tasks/:id/subscribers`, право `boards:edit`),
 * «мои подписки на задачи» (`GET /api/boards/tasks/subscriptions`).
 * Тонкая настройка типов — `user_notification_prefs` scope `task:<id>`.
 */
import { z } from 'zod'

/** Основание подписки: сам/добавили в настройках доски или автоподписка */
export const BOARD_SUBSCRIBER_SOURCES = ['manual', 'auto'] as const
export type BoardSubscriberSource = (typeof BOARD_SUBSCRIBER_SOURCES)[number]

/** Подписчик доски (строка `board_subscribers` + карточка пользователя) */
export interface BoardSubscriberDto {
  userId: number
  name: string
  login: string
  role: string
  /** `manual` — подписался сам / добавлен в настройках; `auto` — автоподписка */
  source: BoardSubscriberSource
  createdAt: string | null
}

/** GET /api/boards/:id/subscribers */
export interface BoardSubscribersResponse {
  items: BoardSubscriberDto[]
  total: number
}

/** Доска, на которую подписан пользователь (GET /api/boards/subscriptions) */
export interface BoardSubscriptionDto {
  boardId: number
  boardName: string
  folderId: number
  folderName: string | null
  createdAt: string | null
}

/** GET /api/boards/subscriptions — «мои подписки» */
export interface BoardSubscriptionsResponse {
  items: BoardSubscriptionDto[]
}

/** Тело PUT /api/boards/:id/subscription — подписаться / отписаться (своя подписка) */
export const BoardSubscriptionUpdateSchema = z.object({
  subscribed: z.boolean()
})
export type BoardSubscriptionUpdateInput = z.infer<typeof BoardSubscriptionUpdateSchema>

/** Ответ PUT /api/boards/:id/subscription */
export interface BoardSubscriptionUpdateResponse {
  subscribed: boolean
  subscribersCount: number
}

/** Тело POST /api/boards/:id/subscribers — добавить подписчика (право boards:edit) */
export const BoardSubscriberAddSchema = z.object({
  userId: z.number().int().positive()
})
export type BoardSubscriberAddInput = z.infer<typeof BoardSubscriberAddSchema>

/** Ответ POST /api/boards/:id/subscribers */
export interface BoardSubscriberAddResponse {
  item: BoardSubscriberDto
  total: number
}

/** Ответ DELETE /api/boards/:id/subscribers/:userId */
export interface BoardSubscriberRemoveResponse {
  total: number
}

// ============================================
// 🎯 ПОДПИСКИ НА ЗАДАЧИ (таблица board_task_subscribers)
// ============================================

/** Подписчик задачи (строка `board_task_subscribers` + карточка пользователя) */
export interface BoardTaskSubscriberDto {
  userId: number
  name: string
  login: string
  role: string
  /** `manual` — подписался сам / добавлен в настройках; `auto` — автоподписка */
  source: BoardSubscriberSource
  createdAt: string | null
}

/** GET /api/boards/tasks/:id/subscribers */
export interface BoardTaskSubscribersResponse {
  items: BoardTaskSubscriberDto[]
  total: number
}

/** Задача, за которой следит пользователь (GET /api/boards/tasks/subscriptions) */
export interface BoardTaskSubscriptionDto {
  taskId: number
  taskTitle: string
  boardId: number
  boardName: string
  folderId: number
  folderName: string | null
  /** Срок задачи (как в BoardTaskDto) */
  dueDate: string | null
  /** Задача завершена (заполнено → завершена) */
  completedDate: string | null
  createdAt: string | null
}

/** GET /api/boards/tasks/subscriptions — «мои подписки на задачи» */
export interface BoardTaskSubscriptionsResponse {
  items: BoardTaskSubscriptionDto[]
}

/** Тело PUT /api/boards/tasks/:id/subscription — следить / перестать следить */
export const BoardTaskSubscriptionUpdateSchema = z.object({
  subscribed: z.boolean()
})
export type BoardTaskSubscriptionUpdateInput = z.infer<typeof BoardTaskSubscriptionUpdateSchema>

/** Ответ PUT /api/boards/tasks/:id/subscription */
export interface BoardTaskSubscriptionUpdateResponse {
  subscribed: boolean
  subscribersCount: number
}

/** Тело POST /api/boards/tasks/:id/subscribers — добавить подписчика (право boards:edit) */
export const BoardTaskSubscriberAddSchema = z.object({
  userId: z.number().int().positive()
})
export type BoardTaskSubscriberAddInput = z.infer<typeof BoardTaskSubscriberAddSchema>

/** Ответ POST /api/boards/tasks/:id/subscribers */
export interface BoardTaskSubscriberAddResponse {
  item: BoardTaskSubscriberDto
  total: number
}

/** Ответ DELETE /api/boards/tasks/:id/subscribers/:userId */
export interface BoardTaskSubscriberRemoveResponse {
  total: number
}
