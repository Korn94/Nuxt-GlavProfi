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
 * - boards — события досок задач (назначение задачи, комментарий, завершение/возврат,
 *            смена срока, удаление задачи; продюсер — server/services/notifications/board/);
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
  /** Значение по умолчанию, если пользователь не переопределял настройку */
  defaultEnabled: boolean
}

export const NOTIFICATION_CATEGORY_META: Record<NotificationCategory, NotificationCategoryMeta> = {
  leads: {
    id: 'leads',
    label: 'Заявки',
    icon: 'mdi:phone-incoming-outline',
    description: 'Заявки с сайта: отправленные формы с именем и телефоном',
    defaultEnabled: true
  },
  boards: {
    id: 'boards',
    label: 'Доски',
    icon: 'mdi:clipboard-text-multiple-outline',
    description: 'Задачи досок: назначения, комментарии, завершение, сроки',
    defaultEnabled: true
  },
  system: {
    id: 'system',
    label: 'Система',
    icon: 'mdi:cog-outline',
    description: 'Системные уведомления',
    defaultEnabled: true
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
  // ── Доски задач ─────────────────────────────────────────────────────
  /** Вам назначена задача (добавили в исполнители) */
  BOARD_TASK_ASSIGNED: 'board.task_assigned',
  /** Новый комментарий в задаче, где вы исполнитель или автор */
  BOARD_TASK_COMMENTED: 'board.task_commented',
  /** Задача перенесена в завершающую колонку */
  BOARD_TASK_COMPLETED: 'board.task_completed',
  /** Задача возвращена в работу (из завершающей колонки / кнопкой «Вернуть») */
  BOARD_TASK_RETURNED: 'board.task_returned',
  /** Изменён срок задачи */
  BOARD_TASK_DUE_CHANGED: 'board.task_due_changed',
  /** Задача удалена */
  BOARD_TASK_DELETED: 'board.task_deleted',
  // ── Задел: системные ────────────────────────────────────────────────
  /** Изменены права доступа пользователя (продюсера пока нет) */
  SYSTEM_PERMISSIONS_CHANGED: 'system.permissions_changed'
} as const

export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES]

/** Тон иконки типа уведомления (как в журнале досок) */
export const NOTIFICATION_TONES = ['accent', 'success', 'danger', 'muted'] as const
export type NotificationTone = (typeof NOTIFICATION_TONES)[number]

export interface NotificationTypeMeta {
  id: string
  category: NotificationCategory
  /** Короткая подпись (для настроек и подсказок) */
  label: string
  /** Иконка (Material Design Icons) */
  icon: string
  tone: NotificationTone
  /** Можно ли выключить этот тип в персональных настройках */
  toggleable: boolean
}

/**
 * Мета известных типов: иконка/подпись/тон (UI ленты) и `category`
 * (настройки уведомлений группируются по категориям).
 */
export const NOTIFICATION_TYPE_META: Record<string, NotificationTypeMeta> = {
  [NOTIFICATION_TYPES.LEAD_FORM_SUBMIT]: {
    id: NOTIFICATION_TYPES.LEAD_FORM_SUBMIT,
    category: 'leads',
    label: 'Заявки с сайта',
    icon: 'mdi:phone-incoming-outline',
    tone: 'accent',
    toggleable: true
  },
  [NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED]: {
    id: NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED,
    category: 'boards',
    label: 'Назначение задачи',
    icon: 'mdi:account-arrow-right-outline',
    tone: 'accent',
    toggleable: true
  },
  [NOTIFICATION_TYPES.BOARD_TASK_COMMENTED]: {
    id: NOTIFICATION_TYPES.BOARD_TASK_COMMENTED,
    category: 'boards',
    label: 'Комментарий к задаче',
    icon: 'mdi:comment-text-outline',
    tone: 'accent',
    toggleable: true
  },
  [NOTIFICATION_TYPES.BOARD_TASK_COMPLETED]: {
    id: NOTIFICATION_TYPES.BOARD_TASK_COMPLETED,
    category: 'boards',
    label: 'Задача завершена',
    icon: 'mdi:check-circle-outline',
    tone: 'success',
    toggleable: true
  },
  [NOTIFICATION_TYPES.BOARD_TASK_RETURNED]: {
    id: NOTIFICATION_TYPES.BOARD_TASK_RETURNED,
    category: 'boards',
    label: 'Задача возвращена в работу',
    icon: 'mdi:backup-restore',
    tone: 'accent',
    toggleable: true
  },
  [NOTIFICATION_TYPES.BOARD_TASK_DUE_CHANGED]: {
    id: NOTIFICATION_TYPES.BOARD_TASK_DUE_CHANGED,
    category: 'boards',
    label: 'Изменён срок задачи',
    icon: 'mdi:calendar-clock',
    tone: 'muted',
    toggleable: true
  },
  [NOTIFICATION_TYPES.BOARD_TASK_DELETED]: {
    id: NOTIFICATION_TYPES.BOARD_TASK_DELETED,
    category: 'boards',
    label: 'Задача удалена',
    icon: 'mdi:trash-can-outline',
    tone: 'danger',
    toggleable: true
  },
  [NOTIFICATION_TYPES.SYSTEM_PERMISSIONS_CHANGED]: {
    id: NOTIFICATION_TYPES.SYSTEM_PERMISSIONS_CHANGED,
    category: 'system',
    label: 'Права доступа изменены',
    icon: 'mdi:shield-account-outline',
    tone: 'muted',
    toggleable: true
  }
}

/** Мета типа (fallback — категория уведомления) */
export function getNotificationTypeMeta(
  type: string,
  category: NotificationCategory
): NotificationTypeMeta {
  const meta = NOTIFICATION_TYPE_META[type]
  if (meta) return meta
  const categoryMeta = NOTIFICATION_CATEGORY_META[category] ?? NOTIFICATION_CATEGORY_META.system
  return {
    id: type,
    category,
    label: categoryMeta.label,
    icon: categoryMeta.icon,
    tone: 'muted',
    toggleable: false
  }
}

/** Типы категории, которые пользователь может включать/выключать в настройках */
export function getToggleableNotificationTypes(category: NotificationCategory): NotificationTypeMeta[] {
  return Object.values(NOTIFICATION_TYPE_META).filter(
    meta => meta.category === category && meta.toggleable
  )
}

/** Ограничения полей уведомления (под размеры колонок user_notifications) */
export const NOTIFICATION_TITLE_MAX = 255
export const NOTIFICATION_BODY_MAX = 1000
export const NOTIFICATION_LINK_MAX = 512

/** Размер страницы списка уведомлений по умолчанию и максимум */
export const NOTIFICATIONS_PAGE_SIZE = 30
export const NOTIFICATIONS_MAX_PAGE_SIZE = 100

/**
 * Окно анти-спам склейки: повторные события одного типа по одной задаче
 * в пределах этого окна не создают новое уведомление, а обновляют существующее
 * (см. `createForUsers` → `coalesce`).
 */
export const NOTIFICATION_COALESCE_WINDOW_MS = 2 * 60 * 1000

/**
 * Ключ склейки уведомлений задачи: `board:task:<taskId>:<type>`.
 * Получатель в уникальность входит через `user_id` (индекс `un_user_coalesce_idx`).
 */
export function buildBoardTaskCoalesceKey(taskId: number, type: string): string {
  return `board:task:${taskId}:${type}`
}

/** Ключ идемпотентности уведомления по записи журнала: `board:log:<logId>:<type>` */
export function buildBoardLogDedupeKey(logId: number, type: string): string {
  return `board:log:${logId}:${type}`
}
