// shared/constants/boardLog.ts
/**
 * 🕘 Журнал изменений досок задач — единый источник истины для сервера и клиента.
 *
 * Кто пишет: `server/services/boards/log.ts` (вызывается из сервиса досок после мутаций).
 * Кто читает: `GET /api/boards/:id/log` → UI (`Boards/BoardLogDrawer.vue`, `Boards/TaskLog.vue`).
 *
 * Модель записи (таблица `boards_log`):
 * - сущность (`entity`) + действие (`action`) + снимок названия (`entityTitle`);
 * - автор (`actorName` — снимок, чтобы журнал читался после удаления пользователя);
 * - `changes` — массив `{ field, from, to }` с УЖЕ человекочитаемыми значениями
 *   (приоритет, даты, имена, колонки): сервер форматирует их общими функциями
 *   (getBoardTaskPriorityLabel / formatBoardDayLong), поэтому запись остаётся
 *   понятной и после удаления колонки/задачи, а клиент лишь показывает пары.
 */

/** Сущности журнала (порядок = порядок чипов-фильтров в UI) */
export const BOARD_LOG_ENTITIES = ['task', 'column', 'board', 'subtask', 'comment'] as const
export type BoardLogEntity = (typeof BOARD_LOG_ENTITIES)[number]

/**
 * Действия журнала.
 * `moved` — перенос задачи в другую (незавершающую) колонку;
 * `completed` — перенос в завершающую колонку (`kind === 'done'`);
 * `reopened` — возврат из завершающей колонки (в т.ч. кнопкой «Вернуть»);
 * `assigned` — изменился состав исполнителей задачи.
 */
export const BOARD_LOG_ACTIONS = [
  'created',
  'updated',
  'moved',
  'completed',
  'reopened',
  'assigned',
  'deleted',
  'commented'
] as const
export type BoardLogAction = (typeof BOARD_LOG_ACTIONS)[number]

/** Тон записи журнала (цвет иконки/полосы в UI) */
export const BOARD_LOG_TONES = ['success', 'accent', 'danger', 'muted'] as const
export type BoardLogTone = (typeof BOARD_LOG_TONES)[number]

export interface BoardLogEntityMeta {
  id: BoardLogEntity
  /** Подпись для фильтра и заголовка записи */
  label: string
  /** Иконка (Material Design Icons) */
  icon: string
}

export const BOARD_LOG_ENTITY_META: Record<BoardLogEntity, BoardLogEntityMeta> = {
  task: { id: 'task', label: 'Задачи', icon: 'mdi:checkbox-marked-circle-outline' },
  column: { id: 'column', label: 'Колонки', icon: 'mdi:view-column-outline' },
  board: { id: 'board', label: 'Доска', icon: 'mdi:view-dashboard-outline' },
  subtask: { id: 'subtask', label: 'Подзадачи', icon: 'mdi:format-list-checks' },
  comment: { id: 'comment', label: 'Комментарии', icon: 'mdi:comment-text-outline' }
}

export interface BoardLogActionMeta {
  id: BoardLogAction
  label: string
  icon: string
  tone: BoardLogTone
}

export const BOARD_LOG_ACTION_META: Record<BoardLogAction, BoardLogActionMeta> = {
  created: { id: 'created', label: 'Создано', icon: 'mdi:plus-circle-outline', tone: 'success' },
  updated: { id: 'updated', label: 'Изменено', icon: 'mdi:pencil-outline', tone: 'muted' },
  moved: { id: 'moved', label: 'Перенесено', icon: 'mdi:arrow-right-bold-outline', tone: 'accent' },
  completed: { id: 'completed', label: 'Завершено', icon: 'mdi:check-circle-outline', tone: 'success' },
  reopened: { id: 'reopened', label: 'Возвращено в работу', icon: 'mdi:backup-restore', tone: 'accent' },
  assigned: { id: 'assigned', label: 'Исполнители', icon: 'mdi:account-multiple-outline', tone: 'accent' },
  deleted: { id: 'deleted', label: 'Удалено', icon: 'mdi:trash-can-outline', tone: 'danger' },
  commented: { id: 'commented', label: 'Комментарий', icon: 'mdi:comment-text-outline', tone: 'accent' }
}

/**
 * Подписи полей diff'а (ключи `changes[].field`).
 * Значения в `from`/`to` — уже готовые строки, подпись нужна только для имени поля.
 */
export const BOARD_LOG_FIELD_LABELS: Record<string, string> = {
  name: 'Название',
  title: 'Название',
  description: 'Описание',
  priority: 'Приоритет',
  startDate: 'Начало',
  dueDate: 'Срок',
  column: 'Колонка',
  assignees: 'Исполнители',
  kind: 'Тип колонки',
  isCompleted: 'Готово',
  comment: 'Комментарий'
}

/** Подпись поля diff'а (для неизвестного ключа — сам ключ) */
export function getBoardLogFieldLabel(field: string): string {
  return BOARD_LOG_FIELD_LABELS[field] ?? field
}

/** Иконка сущности (fallback — доска) */
export function getBoardLogEntityIcon(entity: BoardLogEntity): string {
  return BOARD_LOG_ENTITY_META[entity]?.icon ?? BOARD_LOG_ENTITY_META.board.icon
}

/** Подпись сущности (fallback — «Доска») */
export function getBoardLogEntityLabel(entity: BoardLogEntity): string {
  return BOARD_LOG_ENTITY_META[entity]?.label ?? BOARD_LOG_ENTITY_META.board.label
}

/** Мета действия (fallback — «Изменено») */
export function getBoardLogActionMeta(action: BoardLogAction): BoardLogActionMeta {
  return BOARD_LOG_ACTION_META[action] ?? BOARD_LOG_ACTION_META.updated
}

// ============================================
// ЛИМИТЫ И ОКНА
// ============================================

/** Размер страницы журнала по умолчанию */
export const BOARD_LOG_PAGE_SIZE = 50
/** Максимум записей на страницу */
export const BOARD_LOG_MAX_PAGE_SIZE = 200
/** Сколько дней храним журнал (чистит server/plugins/cleanup.ts) */
export const BOARD_LOG_RETENTION_DAYS = 180
/**
 * Окно склейки серий в UI: события одного автора по одной сущности,
 * укладывающиеся в это окно от первой записи, показываются одной карточкой.
 */
export const BOARD_LOG_RUN_WINDOW_MS = 15 * 60 * 1000
/** Максимальная длина текста diff'а (обрезка сниппетов описания/комментария) */
export const BOARD_LOG_SNIPPET_MAX = 120
