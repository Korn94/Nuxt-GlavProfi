// shared/constants/boardSettings.ts
/**
 * ⚙️ Дефолты и UI-реестр индивидуальных настроек доски задач.
 *
 * Значения по умолчанию — базовое поведение досок: уведомления о назначении,
 * комментариях, сроке и завершении включены; подписки включены; завершённые задачи
 * не скрываются. Уведомления об УДАЛЕНИИ задачи по умолчанию выключены (`onDelete: false`) —
 * меньше шума, включается осознанно в настройках доски.
 *
 * В БД (`boards.settings`) храним только ОТЛИЧИЯ от этих дефолтов —
 * поэтому изменение дефолта здесь автоматически действует на все доски,
 * которые его не переопределяли.
 *
 * `BOARD_SETTINGS_SECTIONS` и `BOARD_SETTINGS_TOGGLES` — декларативный реестр
 * для панели настроек (BoardSettingsDrawer): разметка строится по нему,
 * добавление новой настройки не требует правок шаблона.
 * `stub: true` — заглушка: тумблер показывается, но выключен («Скоро»).
 *
 * ✅ Активны (не заглушки):
 * - `notifications.*` — гейт уведомлений доски: выключенный тумблер запрещает
 *   создание события этого типа (`notifyBoardEvent` →
 *   `isBoardNotificationEnabled`, маппинг `BOARD_NOTIFICATION_SETTING_BY_TYPE`);
 * - `subscriptions.*` — подписки на доску (`server/services/boards/subscribers.ts`,
 *   провайдер аудитории `boardSubscribersProvider`).
 * ⏳ Заглушки: `behavior.*` (поведение канбана).
 */
import { NOTIFICATION_TYPES } from './notifications'
import type { BoardSettings, BoardSettingsSectionId } from '../types/boardSettings'

/** Версия структуры настроек (для будущих миграций формата JSON в БД) */
export const BOARD_SETTINGS_SCHEMA_VERSION = 1

/** Дефолтные настройки доски */
export const BOARD_SETTINGS_DEFAULTS: BoardSettings = {
  notifications: {
    onAssign: true,
    onComment: true,
    onDueChange: true,
    onComplete: true,
    onDelete: false,
  },
  subscriptions: {
    autoSubscribeCreator: true,
    notifySubscribers: true,
  },
  behavior: {
    hideCompleted: false,
    compactCards: false,
    showSubtasksOnCard: true,
    moveCompletedToLast: true,
  },
}

/** Секция панели настроек доски (карточка в drawer'е) */
export interface BoardSettingsSection {
  id: BoardSettingsSectionId
  /** Заголовок карточки */
  label: string
  /** Пояснение под заголовком */
  subtitle: string
  /** Иконка (Material Design Icons) */
  icon: string
}

export const BOARD_SETTINGS_SECTIONS: BoardSettingsSection[] = [
  {
    id: 'notifications',
    label: 'Уведомления по доске',
    subtitle: 'Какие события этой доски присылать участникам',
    icon: 'mdi:bell-ring-outline',
  },
  {
    id: 'subscriptions',
    label: 'Подписки на доску',
    subtitle: 'Кто следит за доской и получает её события',
    icon: 'mdi:account-multiple-plus-outline',
  },
  {
    id: 'behavior',
    label: 'Поведение доски',
    subtitle: 'Отображение и порядок задач на канбане',
    icon: 'mdi:tune-variant',
  },
]

/** Тумблер настройки доски (строка в карточке секции) */
export interface BoardSettingsToggle {
  /** Стабильный идентификатор строки в UI */
  id: string
  section: BoardSettingsSectionId
  /** Ключ внутри секции (`onAssign`, `hideCompleted`, …) */
  key: string
  /** Полный путь настройки `секция.ключ` */
  path: string
  label: string
  hint: string
  /** Заглушка: тумблер выключен и помечен «Скоро» */
  stub: boolean
}

export const BOARD_SETTINGS_TOGGLES: BoardSettingsToggle[] = [
  // ── Уведомления по доске (работают: гейт в notifyBoardEvent →
  //    isBoardNotificationEnabled, маппинг BOARD_NOTIFICATION_SETTING_BY_TYPE) ──
  {
    id: 'notifications.onAssign',
    section: 'notifications',
    key: 'onAssign',
    path: 'notifications.onAssign',
    label: 'Назначение задачи',
    hint: 'Когда на доске назначают исполнителя',
    stub: false,
  },
  {
    id: 'notifications.onComment',
    section: 'notifications',
    key: 'onComment',
    path: 'notifications.onComment',
    label: 'Новый комментарий',
    hint: 'Комментарии к задачам доски',
    stub: false,
  },
  {
    id: 'notifications.onDueChange',
    section: 'notifications',
    key: 'onDueChange',
    path: 'notifications.onDueChange',
    label: 'Изменение срока',
    hint: 'Перенос или снятие срока задачи',
    stub: false,
  },
  {
    id: 'notifications.onComplete',
    section: 'notifications',
    key: 'onComplete',
    path: 'notifications.onComplete',
    label: 'Завершение задачи',
    hint: 'Перенос задачи в завершающую колонку и возврат в работу',
    stub: false,
  },
  {
    id: 'notifications.onDelete',
    section: 'notifications',
    key: 'onDelete',
    path: 'notifications.onDelete',
    label: 'Удаление задачи',
    hint: 'Уведомлять об удалении задачи (по умолчанию выключено — меньше шума)',
    stub: false,
  },

  // ── Подписки на доску (работают: см. server/services/boards/subscribers.ts
  //    и boardSubscribersProvider в notifications/board/audience.ts) ──────
  {
    id: 'subscriptions.autoSubscribeCreator',
    section: 'subscriptions',
    key: 'autoSubscribeCreator',
    path: 'subscriptions.autoSubscribeCreator',
    label: 'Автор задачи — подписчик',
    hint: 'Создатель задачи автоматически подписывается на доску',
    stub: false,
  },
  {
    id: 'subscriptions.notifySubscribers',
    section: 'subscriptions',
    key: 'notifySubscribers',
    path: 'subscriptions.notifySubscribers',
    label: 'События — подписчикам',
    hint: 'Слать события доски всем подписчикам, а не только исполнителям',
    stub: false,
  },

  // ── Поведение доски ─────────────────────────────────────────────────
  {
    id: 'behavior.hideCompleted',
    section: 'behavior',
    key: 'hideCompleted',
    path: 'behavior.hideCompleted',
    label: 'Скрывать завершённые',
    hint: 'Не показывать задачи в колонках завершения',
    stub: true,
  },
  {
    id: 'behavior.compactCards',
    section: 'behavior',
    key: 'compactCards',
    path: 'behavior.compactCards',
    label: 'Компактные карточки',
    hint: 'Меньше отступов — больше задач на экране',
    stub: true,
  },
  {
    id: 'behavior.showSubtasksOnCard',
    section: 'behavior',
    key: 'showSubtasksOnCard',
    path: 'behavior.showSubtasksOnCard',
    label: 'Подзадачи на карточке',
    hint: 'Показывать подзадачи и их прогресс прямо в карточке',
    stub: true,
  },
  {
    id: 'behavior.moveCompletedToLast',
    section: 'behavior',
    key: 'moveCompletedToLast',
    path: 'behavior.moveCompletedToLast',
    label: 'Завершённые — в конец',
    hint: 'Завершённые задачи опускаются в конец колонки',
    stub: true,
  },
]

/** Тумблеры одной секции */
export function getBoardSettingsToggles(section: BoardSettingsSectionId): BoardSettingsToggle[] {
  return BOARD_SETTINGS_TOGGLES.filter(toggle => toggle.section === section)
}

/** Ключ секции `notifications` настроек доски */
export type BoardNotificationSettingKey = keyof BoardSettings['notifications']

/**
 * Тип уведомления доски (`board.*`) → тумблер настроек доски `notifications.*`.
 *
 * - `board.task_returned` — обратная сторона завершения (возврат в работу),
 *   поэтому живёт под тем же тумблером `onComplete`;
 * - `board.task_deleted` — по умолчанию ВЫКЛЮЧЕН (`onDelete: false`), включается
 *   осознанно в настройках доски.
 * Типы вне списка гейтом не ограничиваются (fail-safe: считаем включёнными).
 */
export const BOARD_NOTIFICATION_SETTING_BY_TYPE: Record<string, BoardNotificationSettingKey> = {
  [NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED]: 'onAssign',
  [NOTIFICATION_TYPES.BOARD_TASK_COMMENTED]: 'onComment',
  [NOTIFICATION_TYPES.BOARD_TASK_DUE_CHANGED]: 'onDueChange',
  [NOTIFICATION_TYPES.BOARD_TASK_COMPLETED]: 'onComplete',
  [NOTIFICATION_TYPES.BOARD_TASK_RETURNED]: 'onComplete',
  [NOTIFICATION_TYPES.BOARD_TASK_DELETED]: 'onDelete'
}
