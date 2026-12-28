// server/utils/boardsHttp.ts
/**
 * 🧰 HTTP-хелперы тонких эндпоинтов модуля «Доски задач» (v2).
 *
 * Зачем: ручки `server/api/boards/**` должны оставаться тонкими —
 * разобрать параметры маршрута, провалидировать тело по zod-схеме из
 * `shared/types/boards.ts`, взять текущего пользователя из контекста
 * (JWT и права уже проверил `server/middleware/auth.ts`) и вызвать сервис.
 *
 * Все ошибки — `createError` со статусом 400/401, чтобы клиент получил
 * понятное русское сообщение (см. server/utils/defineApi.ts).
 *
 * @example
 *   const boardId = parseBoardParam(event, 'id', 'ID доски')
 *   const input = await parseBoardBody(event, BoardCreateSchema)
 *   const user = requireBoardUser(event)
 */
import { createError, getQuery, getRouterParam, readBody, type H3Event } from 'h3'
import type { ZodType } from 'zod'
import type { DbUser } from './permissions'

/** Собрать человекочитаемый текст ошибок zod (`path: message; ...`) */
export function formatBoardIssues(issues: Array<{ path: PropertyKey[]; message: string }>): string {
  return issues
    .map(issue => `${issue.path.map(String).join('.') || 'body'}: ${issue.message}`)
    .join('; ')
}

/** Проверить, что значение — положительный цельный ID */
export function isValidBoardId(value: unknown): boolean {
  const id = Number(value)
  return Number.isInteger(id) && id > 0
}

/**
 * Числовой параметр маршрута (`[id]`, `[columnId]`, …).
 * Невалидное значение → 400 `Некорректный <label>`.
 */
export function parseBoardParam(event: H3Event, param: string, label: string): number {
  const raw = getRouterParam(event, param)
  const id = Number(raw)
  if (!raw || !isValidBoardId(id)) {
    throw createError({ statusCode: 400, statusMessage: `Некорректный ${label}` })
  }
  return id
}

/**
 * Необязательный числовой query-параметр (например `?folderId=5`).
 * Пустое значение → `undefined`, мусор → 400.
 */
export function parseBoardQueryId(event: H3Event, name: string, label: string): number | undefined {
  const raw = getQuery(event)[name]
  if (raw === undefined || raw === null || raw === '') return undefined
  if (!isValidBoardId(raw)) {
    throw createError({ statusCode: 400, statusMessage: `Некорректный ${label}` })
  }
  return Number(raw)
}

/**
 * Прочитать и провалидировать JSON-тело запроса по zod-схеме.
 * Ошибка валидации → 400 с перечнем проблемных полей.
 */
export async function parseBoardBody<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
  const raw = await readBody(event).catch(() => null)
  const parsed = schema.safeParse(raw ?? {})
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: `Ошибка валидации: ${formatBoardIssues(parsed.error.issues)}`
    })
  }
  return parsed.data
}

/**
 * Текущий пользователь из контекста запроса (middleware уже проверил JWT
 * и права на страницу `boards`). Нужен для `createdBy` / авторства комментариев.
 */
export function requireBoardUser(event: H3Event): DbUser {
  const user = event.context.user as DbUser | undefined
  if (!user) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }
  return user
}

/** Является ли пользователь администратором (модерация чужих комментариев) */
export function isBoardAdmin(user: DbUser): boolean {
  return user.role === 'admin'
}
