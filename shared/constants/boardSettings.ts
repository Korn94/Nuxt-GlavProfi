// shared/constants/boardSettings.ts
/**
 * ⚙️ Дефолты и UI-реестр индивидуальных настроек доски задач.
 *
 * Значения по умолчанию повторяют текущее поведение досок (до появления настроек):
 * уведомления включены, подписки включены, завершённые задачи не скрываются.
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
 * ✅ Активны (не заглушки): `subscriptions.autoSubscribeCreator` и
 * `subscriptions.notifySubscribers` — подписки на доску реализованы
 * (`server/services/boards/subscribers.ts`, провайдер аудитории
 * `boardSubscribersProvider`). Остальные настройки — по-прежнему заглушки.
 */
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
  // ── Уведомления по доске ────────────────────────────────────────────
  {
    id: 'notifications.onAssign',
    section: 'notifications',
    key: 'onAssign',
    path: 'notifications.onAssign',
    label: 'Назначение задачи',
    hint: 'Когда на доске назначают исполнителя',
    stub: true,
  },
  {
    id: 'notifications.onComment',
    section: 'notifications',
    key: 'onComment',
    path: 'notifications.onComment',
    label: 'Новый комментарий',
    hint: 'Комментарии к задачам доски',
    stub: true,
  },
  {
    id: 'notifications.onDueChange',
    section: 'notifications',
    key: 'onDueChange',
    path: 'notifications.onDueChange',
    label: 'Изменение срока',
    hint: 'Перенос или снятие срока задачи',
    stub: true,
  },
  {
    id: 'notifications.onComplete',
    section: 'notifications',
    key: 'onComplete',
    path: 'notifications.onComplete',
    label: 'Завершение задачи',
    hint: 'Перенос задачи в завершающую колонку',
    stub: true,
  },
  {
    id: 'notifications.onDelete',
    section: 'notifications',
    key: 'onDelete',
    path: 'notifications.onDelete',
    label: 'Удаление задачи',
    hint: 'Когда задачу удалили с доски',
    stub: true,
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
