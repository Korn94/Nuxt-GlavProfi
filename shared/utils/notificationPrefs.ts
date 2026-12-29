// shared/utils/notificationPrefs.ts
/**
 * ⚙️ Чистая логика настроек уведомлений (таблица `user_notification_prefs`).
 *
 * Модель строки: (user_id, scope, category, type) → enabled.
 * - `scope`: `global` | `board:<id>` | `task:<id>` (задел: настройки уровня доски/задачи);
 * - `type`: конкретный тип (`board.task_assigned`) или `'*'` — вся категория.
 *
 * Разрешение (кто «главнее»): сначала область (task > board > global),
 * внутри области — точный тип > `'*'`, если ничего не найдено — значение
 * по умолчанию категории (`NOTIFICATION_CATEGORY_META[category].defaultEnabled`).
 *
 * Используется сервером перед созданием уведомлений
 * (`server/utils/notificationPrefs.ts` → `filterUsersByNotificationPrefs`)
 * и тестами (tests/notification-prefs.test.ts).
 */
import {
  NOTIFICATION_CATEGORY_META,
  type NotificationCategory
} from '../constants/notifications'
import { NOTIFICATION_SCOPE_RE } from '../types/notifications'

/** Глобальная область (значение по умолчанию) */
export const NOTIFICATION_SCOPE_GLOBAL = 'global'

/** Разобранная область действия настройки */
export type ParsedNotificationScope =
  | { kind: 'global' }
  | { kind: 'board'; boardId: number }
  | { kind: 'task'; taskId: number }

/** Строка настройки (минимум полей, нужный для разрешения) */
export interface NotificationPrefRowLike {
  scope: string
  category: string
  type: string
  enabled: boolean
}

/**
 * Собрать scope по контексту события: задача важнее доски, иначе — `global`.
 * Пример: `buildNotificationScope({ boardId: 12, taskId: 345 })` → `'task:345'`.
 */
export function buildNotificationScope(input: {
  boardId?: number | null
  taskId?: number | null
}): string {
  const taskId = Number(input.taskId)
  if (Number.isInteger(taskId) && taskId > 0) return `task:${taskId}`
  const boardId = Number(input.boardId)
  if (Number.isInteger(boardId) && boardId > 0) return `board:${boardId}`
  return NOTIFICATION_SCOPE_GLOBAL
}

/** Разобрать scope (неизвестное значение → null) */
export function parseNotificationScope(scope: unknown): ParsedNotificationScope | null {
  if (typeof scope !== 'string' || !NOTIFICATION_SCOPE_RE.test(scope)) return null
  if (scope === NOTIFICATION_SCOPE_GLOBAL) return { kind: 'global' }
  const [kind, rawId] = scope.split(':')
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) return null
  if (kind === 'board') return { kind: 'board', boardId: id }
  if (kind === 'task') return { kind: 'task', taskId: id }
  return null
}

/** Вес области: task (3) > board (2) > global (1), неизвестная — 0 */
export function getNotificationScopeRank(scope: unknown): number {
  const parsed = parseNotificationScope(scope)
  if (!parsed) return 0
  if (parsed.kind === 'task') return 3
  if (parsed.kind === 'board') return 2
  return 1
}

/** Контекст события для разрешения настроек */
export interface NotificationPrefContext {
  category: NotificationCategory
  type: string
  boardId?: number | null
  taskId?: number | null
}

/**
 * Включён ли тип уведомления у пользователя.
 *
 * `rows` — строки настроек ОДНОГО пользователя (могут быть любые категории/области).
 * Порядок разрешения: задача > доска > глобально; точный тип > `'*'`;
 * если подходящей строки нет — дефолт категории.
 */
export function resolveNotificationPreference(
  rows: readonly NotificationPrefRowLike[],
  context: NotificationPrefContext
): boolean {
  const applicableScopes = [NOTIFICATION_SCOPE_GLOBAL]
  const boardId = Number(context.boardId)
  if (Number.isInteger(boardId) && boardId > 0) applicableScopes.push(`board:${boardId}`)
  const taskId = Number(context.taskId)
  if (Number.isInteger(taskId) && taskId > 0) applicableScopes.push(`task:${taskId}`)

  let best: { row: NotificationPrefRowLike; rank: number } | null = null

  for (const row of rows) {
    if (row.category !== context.category) continue
    if (row.type !== context.type && row.type !== '*') continue
    if (!applicableScopes.includes(row.scope)) continue

    const rank = getNotificationScopeRank(row.scope) * 10 + (row.type === context.type ? 2 : 1)
    if (!best || rank > best.rank) best = { row, rank }
  }

  if (best) return best.row.enabled

  const meta = NOTIFICATION_CATEGORY_META[context.category]
  return meta ? meta.defaultEnabled : true
}

/**
 * Сгруппировать строки настроек по пользователю (для батч-разрешения).
 */
export function groupNotificationPrefsByUser<T extends NotificationPrefRowLike & { userId: number }>(
  rows: readonly T[]
): Map<number, T[]> {
  const result = new Map<number, T[]>()
  for (const row of rows) {
    const list = result.get(row.userId)
    if (list) list.push(row)
    else result.set(row.userId, [row])
  }
  return result
}
