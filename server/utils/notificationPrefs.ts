// server/utils/notificationPrefs.ts
/**
 * ⚙️ Настройки уведомлений пользователя (таблица `user_notification_prefs`).
 *
 * Чтение/запись для API (`/api/notifications/prefs`) и фильтрация получателей
 * перед созданием уведомлений (`filterUsersByNotificationPrefs`).
 *
 * Чистая логика разрешения конфликтов — `shared/utils/notificationPrefs.ts`
 * (`resolveNotificationPreference`): задача > доска > глобально, точный тип > `'*'`.
 *
 * ⚠️ Задел: сейчас UI пишет только `scope: 'global'`. Строки `board:<id>` /
 * `task:<id>` уже поддерживаются моделью и разрешением — их добавит механизм
 * подписки на доску/задачу (следующая итерация), без изменения этого файла.
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db'
import { userNotificationPrefs } from '../db/schema'
import { formatMySQLDate } from './sessions'
import {
  NOTIFICATION_SCOPE_GLOBAL,
  parseNotificationScope,
  resolveNotificationPreference
} from 'shared/utils/notificationPrefs'
import type { NotificationCategory } from 'shared/constants/notifications'
import type {
  NotificationPrefDto,
  NotificationPrefUpdateInput
} from 'shared/types/notifications'

type PrefRow = typeof userNotificationPrefs.$inferSelect

function mapPrefRow(row: PrefRow): NotificationPrefDto {
  return {
    id: row.id,
    scope: row.scope,
    category: row.category as NotificationCategory,
    type: row.type,
    enabled: Boolean(row.enabled)
  }
}

/** Все настройки пользователя (для UI персональных настроек) */
export async function listUserNotificationPrefs(userId: number): Promise<NotificationPrefDto[]> {
  const rows = await db
    .select()
    .from(userNotificationPrefs)
    .where(eq(userNotificationPrefs.userId, userId))
  return rows.map(mapPrefRow)
}

/**
 * Сохранить одну настройку (upsert по (user_id, scope, category, type)).
 * `userId` берётся из JWT на ручке, не из тела запроса.
 */
export async function setUserNotificationPref(
  userId: number,
  input: NotificationPrefUpdateInput
): Promise<NotificationPrefDto> {
  const scope = input.scope || NOTIFICATION_SCOPE_GLOBAL
  const type = input.type || '*'
  const now = formatMySQLDate(new Date())

  await db
    .insert(userNotificationPrefs)
    .values({
      userId,
      scope,
      category: input.category,
      type,
      enabled: input.enabled,
      createdAt: now,
      updatedAt: now
    })
    .onDuplicateKeyUpdate({
      set: { enabled: input.enabled, updatedAt: now }
    })

  const [row] = await db
    .select()
    .from(userNotificationPrefs)
    .where(
      and(
        eq(userNotificationPrefs.userId, userId),
        eq(userNotificationPrefs.scope, scope),
        eq(userNotificationPrefs.category, input.category),
        eq(userNotificationPrefs.type, type)
      )
    )
    .limit(1)

  if (!row) {
    // Строка обязана появиться после upsert — отдаём оптимистичный DTO
    return {
      id: 0,
      scope,
      category: input.category,
      type,
      enabled: input.enabled
    }
  }
  return mapPrefRow(row)
}

/** Контекст события для разрешения настроек */
export interface NotificationPrefsQuery {
  category: NotificationCategory
  type: string
  boardId?: number | null
  taskId?: number | null
}

/**
 * Настройки получателей, применимые к событию (одна батч-выборка).
 * Возвращает Map userId → строки (для `resolveNotificationPreference`).
 */
export async function getNotificationPrefsForUsers(
  userIds: number[],
  query: NotificationPrefsQuery
): Promise<Map<number, PrefRow[]>> {
  const result = new Map<number, PrefRow[]>()
  if (userIds.length === 0) return result

  const scopes = [NOTIFICATION_SCOPE_GLOBAL]
  const boardId = Number(query.boardId)
  if (Number.isInteger(boardId) && boardId > 0) scopes.push(`board:${boardId}`)
  const taskId = Number(query.taskId)
  if (Number.isInteger(taskId) && taskId > 0) scopes.push(`task:${taskId}`)

  const rows = await db
    .select()
    .from(userNotificationPrefs)
    .where(
      and(
        inArray(userNotificationPrefs.userId, userIds),
        eq(userNotificationPrefs.category, query.category),
        inArray(userNotificationPrefs.scope, scopes),
        inArray(userNotificationPrefs.type, [query.type, '*'])
      )
    )

  for (const row of rows) {
    const userId = Number(row.userId)
    const list = result.get(userId)
    if (list) list.push(row)
    else result.set(userId, [row])
  }
  return result
}

/**
 * Оставить только тех получателей, у которых тип уведомления включён.
 * Применяется ДО создания строк: выключенное уведомление не попадает
 * ни в ленту, ни в счётчик непрочитанных.
 */
export async function filterUsersByNotificationPrefs(
  userIds: number[],
  query: NotificationPrefsQuery
): Promise<number[]> {
  if (userIds.length === 0) return []

  const prefsByUser = await getNotificationPrefsForUsers(userIds, query)

  return userIds.filter(userId => {
    const rows = prefsByUser.get(userId) ?? []
    return resolveNotificationPreference(
      rows.map(row => ({
        scope: row.scope,
        category: row.category,
        type: row.type,
        enabled: Boolean(row.enabled)
      })),
      {
        category: query.category,
        type: query.type,
        boardId: query.boardId ?? null,
        taskId: query.taskId ?? null
      }
    )
  })
}

/** Валидна ли область настройки (используется тестами и ручкой) */
export function isKnownNotificationScope(scope: unknown): boolean {
  return parseNotificationScope(scope) !== null
}

/** TRUE, если в таблице есть хотя бы одна настройка пользователя (диагностика) */
export async function hasUserNotificationPrefs(userId: number): Promise<boolean> {
  const [row] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(userNotificationPrefs)
    .where(eq(userNotificationPrefs.userId, userId))
  return (Number(row?.total) || 0) > 0
}
