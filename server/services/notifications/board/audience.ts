// server/services/notifications/board/audience.ts
/**
 * 👥 Аудитория уведомлений досок: КОМУ слать событие по задаче.
 *
 * Расширяемость (задел на подписки и настройки уровня доски/задачи):
 * состав получателей собирается из ПРОВАЙДЕРОВ — массив `BOARD_AUDIENCE_PROVIDERS`.
 * Сейчас их два: исполнители задачи и автор задачи. Позже сюда добавляются
 * `boardSubscribersProvider` / `taskSubscribersProvider` (подписка на доску/задачу)
 * и настройки уровня доски — БЕЗ изменений в местах вызова (`getBoardAudience`).
 *
 * Дальше по конвейеру (`deliver`):
 * 1. дедупликация по пользователю (первое основание важнее);
 * 2. минус автор события (сам себе не уведомляем);
 * 3. `filterBoardNotificationRecipients` — активный + право `boards:view`;
 * 4. настройки `user_notification_prefs` (внутри `createForUsers`, учитывает scope).
 */
import { eq } from 'drizzle-orm'
import { db } from '../../../db'
import { boardsTasks } from '../../../db/schema'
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
 * Зарегистрированные провайдеры аудитории.
 * ⚠️ Задел: подписчики доски/задачи (`board_subscribers`, `task_subscribers`)
 * добавляются сюда отдельными провайдерами.
 */
export const BOARD_AUDIENCE_PROVIDERS: BoardAudienceProvider[] = [
  taskAssigneesProvider,
  taskCreatorProvider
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
