// server/services/notifications/board/notify.ts
/**
 * 📣 Продюсер уведомлений категории «Доски» (типы `board.*`).
 *
 * Вызывается из `server/services/boards/service.ts` после успешной мутации
 * (по id записи журнала — он же источник dedupe-ключа).
 *
 * Конвейер: аудитория (провайдеры) → активные + право boards:view →
 * текст (messages.ts) → `createForUsers` (там — настройки пользователя,
 * анти-спам склейка 2 мин и доставка по каналам).
 *
 * ⚠️ Ошибка уведомления НЕ должна ломать сохранение задачи: всё в try/catch.
 *
 * ⚠️ Переносы задач между колонками (кроме завершения/возврата) НЕ уведомляем —
 * они только в журнале: это главный источник шума.
 */
import {
  buildBoardLogDedupeKey,
  buildBoardTaskCoalesceKey
} from 'shared/constants/notifications'
import { createForUsers } from '../service'
import { filterBoardNotificationRecipients } from '../recipients'
import { collectBoardAudience, type BoardAudienceMember } from './audience'
import { buildBoardNotificationMessage } from './messages'

export interface NotifyBoardEventInput {
  /** id записи журнала (источник dedupe-ключа; null — журнал не записался) */
  logId: number | null
  /** Тип уведомления (NOTIFICATION_TYPES.BOARD_*) */
  type: string
  board: { id: number; name: string; folderId?: number | null }
  task: { id: number; title: string }
  actor: { id: number; name?: string | null } | null
  columnName?: string | null
  due?: { from?: string | null; to?: string | null } | null
  commentSnippet?: string | null
  assigneeNames?: string[] | null
  /**
   * Заранее собранная аудитория — нужна для событий, после которых задачи уже нет
   * (удаление): провайдеры по taskId ничего не найдут.
   */
  audience?: BoardAudienceMember[] | null
}

/**
 * Создать уведомления по событию доски.
 * Возвращает количество СОЗДАННЫХ уведомлений (склеенные не считаются).
 */
export async function notifyBoardEvent(input: NotifyBoardEventInput): Promise<number> {
  try {
    const actorId = input.actor?.id ?? null

    const audience =
      input.audience ??
      (await collectBoardAudience({
        boardId: input.board.id,
        taskId: input.task.id,
        actorId,
        type: input.type
      }))

    const candidates = audience
      .map(member => Number(member.userId))
      .filter(userId => Number.isInteger(userId) && userId > 0 && userId !== actorId)

    if (candidates.length === 0) return 0

    const recipients = await filterBoardNotificationRecipients(candidates)
    if (recipients.length === 0) return 0

    const message = buildBoardNotificationMessage(input.type, {
      board: input.board,
      task: input.task,
      actorName: input.actor?.name ?? null,
      columnName: input.columnName ?? null,
      due: input.due ?? null,
      commentSnippet: input.commentSnippet ?? null,
      assigneeNames: input.assigneeNames ?? null
    })

    const created = await createForUsers({
      userIds: recipients,
      category: 'boards',
      type: input.type,
      title: message.title,
      body: message.body,
      link: message.link,
      payload: message.payload,
      sourceType: 'board_task',
      sourceId: String(input.task.id),
      dedupeKey: input.logId != null ? buildBoardLogDedupeKey(input.logId, input.type) : null,
      coalesce: { key: buildBoardTaskCoalesceKey(input.task.id, input.type) },
      context: { boardId: input.board.id, taskId: input.task.id }
    })

    return created.length
  } catch (error) {
    console.warn('[Notifications] ⚠️ Не удалось создать уведомление по событию доски:', error)
    return 0
  }
}
