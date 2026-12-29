// server/services/notifications/board/audience.ts
/**
 * 👥 Аудитория уведомлений досок: КОМУ слать событие по задаче.
 *
 * Состав получателей собирается из ПРОВАЙДЕРОВ — массив `BOARD_AUDIENCE_PROVIDERS`:
 * 1. `taskAssigneesProvider` — исполнители задачи;
 * 2. `taskCreatorProvider` — автор (создатель) задачи;
 * 3. `boardSubscribersProvider` — подписчики доски (колокольчик в шапке доски,
 *    таблица `board_subscribers`); гейт — настройка доски
 *    `subscriptions.notifySubscribers`, правила по типу — `shouldNotifyBoardSubscribers`
 *    (`board.task_assigned` — адресное, `board.task_deleted` — шум).
 *
 * Дальше по конвейеру (`deliver`):
 * 1. дедупликация по пользователю (первое основание важнее: assignee > creator > subscriber);
 * 2. минус автор события (сам себе не уведомляем);
 * 3. `filterBoardNotificationRecipients` — активный + право `boards:view`;
 * 4. настройки `user_notification_prefs` (внутри `createForUsers`, учитывает scope
 *    `board:<id>` — тонкая настройка типов по конкретной доске).
 */
import { eq } from 'drizzle-orm'
import { db } from '../../../db'
import { boardSubscribers, boards, boardsTasks } from '../../../db/schema'
import { NOTIFICATION_TYPES } from 'shared/constants/notifications'
import { normalizeBoardSettings } from 'shared/utils/boardSettings'
import * as repo from '../../boards/repository'

/** Основание, по которому пользователь попал в аудиторию */
export type BoardAudienceReason =
  /** Исполнитель задачи */
  | 'assignee'
  /** Автор (создатель) задачи */
  | 'creator'
  /** Задел: подписчик доски/задачи */
  | 'subscriber'

export interface BoardAudienceMember {
  userId: number
  reason: BoardAudienceReason
}

export interface BoardAudienceQuery {
  boardId: number
  /** Задача события (null — событие уровня доски/колонки) */
  taskId: number | null
  /** Автор события (исключается из получателей) */
  actorId: number | null
  /** Тип уведомления (провайдер может учитывать, кому событие вообще интересно) */
  type: string
}

/** Провайдер состава аудитории */
export type BoardAudienceProvider = (query: BoardAudienceQuery) => Promise<BoardAudienceMember[]>

/** Исполнители задачи */
async function taskAssigneesProvider(query: BoardAudienceQuery): Promise<BoardAudienceMember[]> {
  if (!query.taskId) return []
  const rows = await repo.selectAssigneesByTask(query.taskId)
  return rows.map(row => ({ userId: Number(row.id), reason: 'assignee' as const }))
}

/** Автор (создатель) задачи */
async function taskCreatorProvider(query: BoardAudienceQuery): Promise<BoardAudienceMember[]> {
  if (!query.taskId) return []
  const [task] = await db
    .select({ createdBy: boardsTasks.createdBy })
    .from(boardsTasks)
    .where(eq(boardsTasks.id, query.taskId))
    .limit(1)
  const createdBy = Number(task?.createdBy)
  return Number.isInteger(createdBy) && createdBy > 0
    ? [{ userId: createdBy, reason: 'creator' as const }]
    : []
}

/**
 * Типы событий, которые НЕ шлём подписчикам доски:
 * - `board.task_assigned` — событие адресное (только назначенным, аудитория
 *   передаётся явно) — подписчику чужая задача не интересна;
 * - `board.task_deleted` — шум для подписчиков, ссылка ведёт в удалённую задачу.
 * Остальные события доски (комментарий, завершение, возврат, смена срока) — шлём.
 */
export const BOARD_SUBSCRIBER_EXCLUDED_TYPES: readonly string[] = [
  NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED,
  NOTIFICATION_TYPES.BOARD_TASK_DELETED
]

/** Интересно ли событие этого типа подписчикам доски (чистая логика, для тестов) */
export function shouldNotifyBoardSubscribers(type: string): boolean {
  return !BOARD_SUBSCRIBER_EXCLUDED_TYPES.includes(type)
}

/**
 * Подписчики доски (`board_subscribers`).
 * Уважает настройку доски `subscriptions.notifySubscribers` («События — подписчикам»).
 */
async function boardSubscribersProvider(query: BoardAudienceQuery): Promise<BoardAudienceMember[]> {
  if (!shouldNotifyBoardSubscribers(query.type)) return []

  const [board] = await db
    .select({ settings: boards.settings })
    .from(boards)
    .where(eq(boards.id, query.boardId))
    .limit(1)
  if (!board) return []
  if (!normalizeBoardSettings(board.settings).subscriptions.notifySubscribers) return []

  const rows = await db
    .select({ userId: boardSubscribers.userId })
    .from(boardSubscribers)
    .where(eq(boardSubscribers.boardId, query.boardId))

  return rows.map(row => ({ userId: Number(row.userId), reason: 'subscriber' as const }))
}

/**
 * Зарегистрированные провайдеры аудитории.
 * ⚠️ Задел: подписчики задачи (`task_subscribers`) добавляются сюда отдельным провайдером.
 */
export const BOARD_AUDIENCE_PROVIDERS: BoardAudienceProvider[] = [
  taskAssigneesProvider,
  taskCreatorProvider,
  boardSubscribersProvider
]

/**
 * Собрать аудиторию события: объединить провайдеров, убрать дубли и автора.
 * Без фильтрации по правам/настройкам (её делает `resolveBoardRecipients`).
 */
export async function collectBoardAudience(query: BoardAudienceQuery): Promise<BoardAudienceMember[]> {
  const result: BoardAudienceMember[] = []
  const seen = new Set<number>()

  for (const provider of BOARD_AUDIENCE_PROVIDERS) {
    let members: BoardAudienceMember[] = []
    try {
      members = await provider(query)
    } catch (error) {
      // Ошибка одного провайдера не должна оставлять остальных без уведомления
      console.warn('[Notifications] ⚠️ Провайдер аудитории доски упал:', error)
      continue
    }
    for (const member of members) {
      const userId = Number(member.userId)
      if (!Number.isInteger(userId) || userId <= 0) continue
      if (query.actorId && userId === Number(query.actorId)) continue
      if (seen.has(userId)) continue
      seen.add(userId)
      result.push({ userId, reason: member.reason })
    }
  }

  return result
}
