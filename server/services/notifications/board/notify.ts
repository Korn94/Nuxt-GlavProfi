// server/services/notifications/board/notify.ts
/**
 * 📣 Продюсер уведомлений категории «Доски» (типы `board.*`).
 *
 * Вызывается из `server/services/boards/service.ts` после успешной мутации
 * (по id записи журнала — он же источник dedupe-ключа).
 *
 * Конвейер: гейт настроек доски (`notifications.*` → `isBoardNotificationEnabled`) →
 * аудитория (провайдеры) → активные + право boards:view →
 * текст (messages.ts) → `createForUsers` (там — настройки пользователя,
 * анти-спам склейка 2 мин и доставка по каналам).
 *
 * ⚠️ Гейт настроек доски: выключенный тумблер (`notifications.onAssign`,
 * `onComment`, `onDueChange`, `onComplete`, `onDelete`) запрещает создание
 * события этого типа для ВСЕХ получателей. `board.task_deleted` по умолчанию
 * выключен (`onDelete: false`). Неизвестный тип настройкой не управляется.
 *
 * ⚠️ Ошибка уведомления НЕ должна ломать сохранение задачи: всё в try/catch.
 *
 * ⚠️ Переносы задач между колонками (кроме завершения/возврата) НЕ уведомляем —
 * они только в журнале: это главный источник шума.
 */
import { eq } from 'drizzle-orm'
import { db } from '../../../db'
import { boards } from '../../../db/schema'
import {
  buildBoardLogDedupeKey,
  buildBoardTaskCoalesceKey
} from 'shared/constants/notifications'
import { isBoardNotificationEnabled } from 'shared/utils/boardSettings'
import { createForUsers } from '../service'
import { filterBoardNotificationRecipients } from '../recipients'
import { collectBoardAudience, type BoardAudienceMember } from './audience'
import { buildBoardNotificationMessage } from './messages'

export interface NotifyBoardEventInput {
  /** id записи журнала (источник dedupe-ключа; null — журнал не записался) */
  logId: number | null
  /** Тип уведомления (NOTIFICATION_TYPES.BOARD_*) */
  type: string
  board: {
    id: number
    name: string
    folderId?: number | null
    /**
     * Сырое значение `boards.settings` (для гейта настроек доски).
     * Если не передано — читается из БД по `board.id`.
     */
    settings?: unknown
  }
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
 * Настройки доски для гейта уведомлений: переданные в событии как есть,
 * иначе — из БД (одна выборка `boards.settings`).
 */
async function resolveBoardSettings(board: NotifyBoardEventInput['board']): Promise<unknown> {
  if (board.settings !== undefined) return board.settings
  const [row] = await db
    .select({ settings: boards.settings })
    .from(boards)
    .where(eq(boards.id, board.id))
    .limit(1)
  return row?.settings ?? null
}

/**
 * Создать уведомления по событию доски.
 * Возвращает количество СОЗДАННЫХ уведомлений (склеенные не считаются).
 */
export async function notifyBoardEvent(input: NotifyBoardEventInput): Promise<number> {
  try {
    // 🔔 Гейт настроек доски «Уведомления по доске»: выключенный тип не создаём вовсе
    const settings = await resolveBoardSettings(input.board)
    if (!isBoardNotificationEnabled(settings, input.type)) return 0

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
