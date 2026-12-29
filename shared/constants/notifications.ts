// shared/constants/notifications.ts
/**
 * 🔔 Центр уведомлений кабинета (колокольчик в сайдбаре + /cabinet/notifications).
 *
 * Единый источник истины для сервера (валидация, создание уведомлений) и клиента
 * (вкладки-категории, подписи, иконки).
 *
 * ⚠️ Не путать с тост-уведомлениями (app/composables/useNotifications.ts):
 * здесь — сохраняемые в БД уведомления пользователя (таблица user_notifications),
 * у каждого есть категория и состояние «прочитано».
 *
 * Категории:
 * - leads  — заявки с сайта (серверно подтверждённые отправки форм /api/send-message);
 * - boards — события досок задач (задел: категория и типы зарезервированы, продюсеров пока нет);
 * - system — системные уведомления (задел).
 *
 * Тип уведомления (колонка `type`) — свободная строка: новые типы добавляются
 * без миграции БД, константы ниже — для единообразия и типобезопасности.
 */

export const NOTIFICATION_CATEGORIES = ['leads', 'boards', 'system'] as const

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]

export interface NotificationCategoryMeta {
  id: NotificationCategory
  /** Подпись на вкладке */
  label: string
  /** Иконка (Material Design Icons) */
  icon: string
  /** Пояснение для пустого состояния раздела */
  description: string
}

export const NOTIFICATION_CATEGORY_META: Record<NotificationCategory, NotificationCategoryMeta> = {
  leads: {
    id: 'leads',
    label: 'Заявки',
    icon: 'mdi:phone-incoming-outline',
    description: 'Заявки с сайта: отправленные формы с именем и телефоном'
  },
  boards: {
    id: 'boards',
    label: 'Доски',
    icon: 'mdi:clipboard-text-multiple-outline',
    description: 'События досок задач (раздел в разработке)'
  },
  system: {
    id: 'system',
    label: 'Система',
    icon: 'mdi:cog-outline',
    description: 'Системные уведомления'
  }
}

export function isNotificationCategory(value: unknown): value is NotificationCategory {
  return typeof value === 'string' && (NOTIFICATION_CATEGORIES as readonly string[]).includes(value)
}

/**
 * Известные типы уведомлений.
 * ⚠️ Тип НЕ ограничивает БД (varchar) — список нужен для единообразия кода.
 */
export const NOTIFICATION_TYPES = {
  /** Заявка с сайта: форма успешно дошла до сервера (/api/send-message) */
  LEAD_FORM_SUBMIT: 'lead.form_submit',
  // ── Задел: доски задач ──────────────────────────────────────────────
  /** Назначена задача / подзадача (продюсера пока нет) */
  BOARD_TASK_ASSIGNED: 'board.task_assigned',
  // ── Задел: системные ────────────────────────────────────────────────
  /** Изменены права доступа пользователя (продюсера пока нет) */
  SYSTEM_PERMISSIONS_CHANGED: 'system.permissions_changed'
} as const

export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES]

/** Ограничения полей уведомления (под размеры колонок user_notifications) */
export const NOTIFICATION_TITLE_MAX = 255
export const NOTIFICATION_BODY_MAX = 1000
export const NOTIFICATION_LINK_MAX = 512

/** Размер страницы списка уведомлений по умолчанию и максимум */
export const NOTIFICATIONS_PAGE_SIZE = 30
export const NOTIFICATIONS_MAX_PAGE_SIZE = 100
