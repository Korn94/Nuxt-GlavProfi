// server/services/notifications/board/messages.ts
/**
 * ✍️ Тексты уведомлений досок (чистые функции, без БД — покрываются unit-тестами).
 *
 * Правила:
 * - заголовок — суть события + название задачи в «кавычках»;
 * - тело — «где» (доска, колонка, срок) и «что» (кто/сниппет комментария/было → стало);
 * - ссылка — deep-link в раздел досок на конкретную задачу
 *   (`/cabinet/boards?folder=<id>&board=<id>&task=<id>`);
 * - payload — снимок события (стабильные примитивы для ленты/аналитики).
 *
 * Все строки обрезаются по лимитам колонок user_notifications.
 */
import {
  NOTIFICATION_BODY_MAX,
  NOTIFICATION_LINK_MAX,
  NOTIFICATION_TITLE_MAX,
  NOTIFICATION_TYPES
} from 'shared/constants/notifications'
import type { NotificationPayload } from 'shared/types/notifications'
import { formatBoardDayLong } from 'shared/utils/boardTaskDates'

export interface BoardNotificationMessageInput {
  board: { id: number; name: string; folderId?: number | null }
  task: { id: number; title: string }
  /** Имя автора события (для «Иван: комментарий» и payload) */
  actorName?: string | null
  /** Колонка, в которой задача находится/оказалась */
  columnName?: string | null
  /** Сроки: было → стало (для события «изменён срок» и «срок» в теле) */
  due?: { from?: string | null; to?: string | null } | null
  /** Сниппет комментария (для события «новый комментарий») */
  commentSnippet?: string | null
  /** Имена исполнителей задачи (для payload) */
  assigneeNames?: string[] | null
}

export interface BoardNotificationMessage {
  title: string
  body: string | null
  link: string
  payload: NotificationPayload
}

function clip(value: string, max: number): string {
  const text = value.trim()
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}

function cleanText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

/** Ссылка на задачу в разделе досок (folder нужен, чтобы поднялись табы папки) */
export function buildBoardTaskLink(input: {
  folderId?: number | null
  boardId: number
  taskId?: number | null
}): string {
  const params = new URLSearchParams()
  const folderId = Number(input.folderId)
  if (Number.isInteger(folderId) && folderId > 0) params.set('folder', String(folderId))
  params.set('board', String(input.boardId))
  const taskId = Number(input.taskId)
  if (Number.isInteger(taskId) && taskId > 0) params.set('task', String(taskId))
  return clip(`/cabinet/boards?${params.toString()}`, NOTIFICATION_LINK_MAX)
}

function joinParts(parts: Array<string | null | undefined>): string | null {
  const list = parts.map(part => (part ?? '').trim()).filter(Boolean)
  return list.length > 0 ? clip(list.join(' · '), NOTIFICATION_BODY_MAX) : null
}

function boardPart(name: string): string {
  return `Доска «${clip(name || 'Без названия', 120)}»`
}

function columnPart(columnName: string | null | undefined): string | null {
  const name = cleanText(columnName)
  return name ? `Колонка «${clip(name, 120)}»` : null
}

function duePart(due: string | null | undefined): string | null {
  const day = formatBoardDayLong(due)
  return day ? `Срок: ${day}` : null
}

function dueChangePart(
  due: { from?: string | null; to?: string | null } | null | undefined
): string | null {
  if (!due) return null
  const from = formatBoardDayLong(due.from) || 'не задан'
  const to = formatBoardDayLong(due.to) || 'не задан'
  if (from === to) return null
  return `Срок: ${from} → ${to}`
}

/**
 * Собрать уведомление по типу события.
 * Неизвестный тип → нейтральный текст «Событие на доске «…»».
 */
export function buildBoardNotificationMessage(
  type: string,
  input: BoardNotificationMessageInput
): BoardNotificationMessage {
  const taskTitle = clip(input.task.title || 'Без названия', 160)
  const actorName = cleanText(input.actorName) || 'Пользователь'
  const link = buildBoardTaskLink({
    folderId: input.board.folderId ?? null,
    boardId: input.board.id,
    taskId: input.task.id
  })

  const payload: NotificationPayload = {
    boardId: input.board.id,
    boardName: clip(input.board.name || 'Без названия', 160),
    taskId: input.task.id,
    taskTitle,
    columnName: cleanText(input.columnName) || null,
    actorName,
    dueFrom: formatBoardDayLong(input.due?.from) || null,
    dueTo: formatBoardDayLong(input.due?.to) || null,
    comment: cleanText(input.commentSnippet) || null,
    assignees: (input.assigneeNames ?? []).map(cleanText).filter(Boolean).join(', ') || null
  }

  let title = `Событие на доске «${clip(input.board.name || 'Без названия', 120)}»`
  let body: string | null = null

  switch (type) {
    case NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED:
      title = `Вам назначена задача: «${taskTitle}»`
      body = joinParts([
        boardPart(input.board.name),
        columnPart(input.columnName),
        duePart(input.due?.to)
      ])
      break

    case NOTIFICATION_TYPES.BOARD_TASK_COMMENTED: {
      title = `Новый комментарий: «${taskTitle}»`
      const snippet = cleanText(input.commentSnippet)
      body = joinParts([
        snippet ? `${actorName}: ${clip(snippet, 300)}` : null,
        boardPart(input.board.name),
        columnPart(input.columnName)
      ])
      break
    }

    case NOTIFICATION_TYPES.BOARD_TASK_COMPLETED:
      title = `Задача завершена: «${taskTitle}»`
      body = joinParts([
        boardPart(input.board.name),
        columnPart(input.columnName),
        duePart(input.due?.to)
      ])
      break

    case NOTIFICATION_TYPES.BOARD_TASK_RETURNED:
      title = `Задача возвращена в работу: «${taskTitle}»`
      body = joinParts([
        boardPart(input.board.name),
        columnPart(input.columnName),
        `Вернул: ${clip(actorName, 80)}`
      ])
      break

    case NOTIFICATION_TYPES.BOARD_TASK_DUE_CHANGED:
      title = `Изменён срок задачи: «${taskTitle}»`
      body = joinParts([
        boardPart(input.board.name),
        dueChangePart(input.due),
        `Изменил: ${clip(actorName, 80)}`
      ])
      break

    case NOTIFICATION_TYPES.BOARD_TASK_DELETED:
      title = `Задача удалена: «${taskTitle}»`
      body = joinParts([
        boardPart(input.board.name),
        columnPart(input.columnName),
        `Удалил: ${clip(actorName, 80)}`
      ])
      break

    default:
      body = joinParts([boardPart(input.board.name), `Задача «${taskTitle}»`])
  }

  return {
    title: clip(title, NOTIFICATION_TITLE_MAX),
    body,
    link,
    payload
  }
}