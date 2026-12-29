// server/services/boards/taskSubscribers.ts
/**
 * 🎯 Подписки на задачи досок (таблица `board_task_subscribers`).
 *
 * Подписка = пользователь «следит» за конкретной задачей (колокольчик в карточке
 * задачи) и получает её события помимо персональных оснований (исполнитель /
 * автор задачи). Аудиторию уведомлений расширяет `taskSubscribersProvider`
 * (`server/services/notifications/board/audience.ts`), исключения по типу — те же,
 * что у подписчиков доски (`assigned`, `deleted`).
 *
 * Точки входа:
 * - `setTaskSubscription` — своя подписка (колокольчик, `PUT /api/boards/tasks/:id/subscription`);
 * - `listTaskSubscribers` / `addTaskSubscriber` / `removeTaskSubscriber` —
 *   управление списком (право `boards:edit` на мутации);
 * - `listMyTaskSubscriptions` — «Мои подписки на задачи» в личных настройках;
 * - `autoSubscribeTaskCommentAuthor` — автоподписка автора комментария (`source: 'auto'`);
 * - `getTaskSubscriberFlags` — `counts` / `subscribedIds` для `BoardTaskDto.isSubscribed`
 *   в снапшоте (одна выборка на список задач).
 *
 * ⚠️ Подписка ≠ настройки уведомлений: тонкая настройка типов по задаче живёт
 * в `user_notification_prefs` (scope `task:<id>`).
 * ⚠️ Автоподписка и любые ошибки подписок НЕ должны ломать основную мутацию
 * (комментарий): в автоподписке исключение ловится внутри.
 */
import { createError } from 'h3'
import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import { db } from '../../db'
import { boardFolders, boardTaskSubscribers, boards, boardsTasks, users } from '../../db/schema'
import type {
  BoardSubscriberSource,
  BoardTaskSubscriberAddInput,
  BoardTaskSubscriberAddResponse,
  BoardTaskSubscriberDto,
  BoardTaskSubscriberRemoveResponse,
  BoardTaskSubscribersResponse,
  BoardTaskSubscriptionDto,
  BoardTaskSubscriptionUpdateResponse
} from 'shared/types/boardSubscriptions'

function notFound(message: string): never {
  throw createError({ statusCode: 404, statusMessage: message })
}

/** Задача существует (иначе 404) */
async function requireTaskExists(taskId: number): Promise<void> {
  const [row] = await db
    .select({ id: boardsTasks.id })
    .from(boardsTasks)
    .where(eq(boardsTasks.id, taskId))
    .limit(1)
  if (!row) notFound('Задача не найдена')
}

/** Кандидат в подписчики: активный пользователь (не заблокирован, не удалён, не партнёр) */
async function requireSubscriberUser(userId: number): Promise<void> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        eq(users.isBlocked, false),
        isNull(users.deletedAt),
        ne(users.role, 'partner')
      )
    )
    .limit(1)
  if (!row) {
    throw createError({ statusCode: 400, statusMessage: 'Пользователь не найден' })
  }
}

/** Строка подписчика задачи + карточка пользователя */
const subscriberColumns = {
  userId: boardTaskSubscribers.userId,
  name: users.name,
  login: users.login,
  role: users.role,
  source: boardTaskSubscribers.source,
  createdAt: boardTaskSubscribers.createdAt
}

function mapSubscriberRow(row: {
  userId: number | null
  name: string | null
  login: string | null
  role: string | null
  source: string | null
  createdAt: string | Date | null
}): BoardTaskSubscriberDto {
  return {
    userId: Number(row.userId),
    name: row.name ?? 'Пользователь',
    login: row.login ?? '',
    role: row.role ?? '',
    source: row.source === 'auto' ? 'auto' : 'manual',
    createdAt: row.createdAt ? String(row.createdAt) : null
  }
}

/** Подписчики задачи (по дате подписки) */
async function selectTaskSubscribers(taskId: number): Promise<BoardTaskSubscriberDto[]> {
  const rows = await db
    .select(subscriberColumns)
    .from(boardTaskSubscribers)
    .leftJoin(users, eq(boardTaskSubscribers.userId, users.id))
    .where(eq(boardTaskSubscribers.taskId, taskId))
    .orderBy(asc(boardTaskSubscribers.createdAt), asc(boardTaskSubscribers.id))
  return rows.map(mapSubscriberRow)
}

/** Количество подписчиков задачи */
export async function countTaskSubscribers(taskId: number): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(boardTaskSubscribers)
    .where(eq(boardTaskSubscribers.taskId, taskId))
  return Number(row?.total) || 0
}

/** Список подписчиков задачи (панель настроек задачи) */
export async function listTaskSubscribers(taskId: number): Promise<BoardTaskSubscribersResponse> {
  await requireTaskExists(taskId)
  const items = await selectTaskSubscribers(taskId)
  return { items, total: items.length }
}

/** Вставить подписку (идемпотентно: повтор не создаёт дубль и не меняет `source`) */
async function insertTaskSubscriber(
  taskId: number,
  userId: number,
  source: BoardSubscriberSource
): Promise<void> {
  await db
    .insert(boardTaskSubscribers)
    .ignore()
    .values({ taskId, userId, source })
}

/** Удалить подписку (идемпотентно) */
async function deleteTaskSubscriber(taskId: number, userId: number): Promise<void> {
  await db
    .delete(boardTaskSubscribers)
    .where(and(eq(boardTaskSubscribers.taskId, taskId), eq(boardTaskSubscribers.userId, userId)))
}

/**
 * Добавить подписчика задачи (право `boards:edit` проверяет ручка).
 * Повторное добавление идемпотентно — возвращается текущая запись.
 */
export async function addTaskSubscriber(
  taskId: number,
  input: BoardTaskSubscriberAddInput
): Promise<BoardTaskSubscriberAddResponse> {
  await requireTaskExists(taskId)
  await requireSubscriberUser(input.userId)
  await insertTaskSubscriber(taskId, input.userId, 'manual')

  const items = await selectTaskSubscribers(taskId)
  const item = items.find(row => row.userId === input.userId)
  if (!item) {
    // Строка обязана появиться после вставки — отдаём оптимистичный DTO
    return {
      item: {
        userId: input.userId,
        name: 'Пользователь',
        login: '',
        role: '',
        source: 'manual',
        createdAt: null
      },
      total: items.length
    }
  }
  return { item, total: items.length }
}

/** Убрать подписчика задачи (настройки задачи — право `boards:edit`) */
export async function removeTaskSubscriber(
  taskId: number,
  userId: number
): Promise<BoardTaskSubscriberRemoveResponse> {
  await requireTaskExists(taskId)
  await deleteTaskSubscriber(taskId, userId)
  return { total: await countTaskSubscribers(taskId) }
}

/**
 * Своя подписка на задачу: следить / перестать следить (колокольчик в карточке).
 * `userId` — из JWT (свои данные), повторный вызов идемпотентен.
 */
export async function setTaskSubscription(
  taskId: number,
  userId: number,
  subscribed: boolean
): Promise<BoardTaskSubscriptionUpdateResponse> {
  await requireTaskExists(taskId)
  if (subscribed) await insertTaskSubscriber(taskId, userId, 'manual')
  else await deleteTaskSubscriber(taskId, userId)
  return { subscribed, subscribersCount: await countTaskSubscribers(taskId) }
}

/** «Мои подписки на задачи»: задачи, за которыми следит пользователь (личные настройки) */
export async function listMyTaskSubscriptions(
  userId: number
): Promise<BoardTaskSubscriptionDto[]> {
  const rows = await db
    .select({
      taskId: boardsTasks.id,
      taskTitle: boardsTasks.title,
      boardId: boards.id,
      boardName: boards.name,
      folderId: boards.folderId,
      folderName: boardFolders.name,
      dueDate: boardsTasks.dueDate,
      completedDate: boardsTasks.completedDate,
      createdAt: boardTaskSubscribers.createdAt
    })
    .from(boardTaskSubscribers)
    .innerJoin(boardsTasks, eq(boardTaskSubscribers.taskId, boardsTasks.id))
    .innerJoin(boards, eq(boardsTasks.boardId, boards.id))
    .leftJoin(boardFolders, eq(boards.folderId, boardFolders.id))
    .where(eq(boardTaskSubscribers.userId, userId))
    .orderBy(desc(boardTaskSubscribers.createdAt), desc(boardTaskSubscribers.id))

  return rows.map(row => ({
    taskId: Number(row.taskId),
    taskTitle: row.taskTitle ?? 'Без названия',
    boardId: Number(row.boardId),
    boardName: row.boardName ?? 'Без названия',
    folderId: Number(row.folderId),
    folderName: row.folderName ?? null,
    dueDate: row.dueDate ?? null,
    completedDate: row.completedDate ?? null,
    createdAt: row.createdAt ? String(row.createdAt) : null
  }))
}

/**
 * Флаги подписок на задачи (одна выборка на список задач):
 * - `counts` — количество подписчиков по каждой задаче;
 * - `subscribedIds` — задачи, за которыми следит `viewerId` (может не быть).
 */
export async function getTaskSubscriberFlags(
  taskIds: number[],
  viewerId?: number | null
): Promise<{ counts: Map<number, number>; subscribedIds: Set<number> }> {
  const counts = new Map<number, number>()
  const subscribedIds = new Set<number>()

  const ids = [...new Set(taskIds.map(Number).filter(id => Number.isInteger(id) && id > 0))]
  if (ids.length === 0) return { counts, subscribedIds }

  try {
    const countRows = await db
      .select({ taskId: boardTaskSubscribers.taskId, total: sql<number>`COUNT(*)` })
      .from(boardTaskSubscribers)
      .where(inArray(boardTaskSubscribers.taskId, ids))
      .groupBy(boardTaskSubscribers.taskId)
    for (const row of countRows) counts.set(Number(row.taskId), Number(row.total) || 0)

    const viewer = Number(viewerId)
    if (Number.isInteger(viewer) && viewer > 0) {
      const mine = await db
        .select({ taskId: boardTaskSubscribers.taskId })
        .from(boardTaskSubscribers)
        .where(
          and(inArray(boardTaskSubscribers.taskId, ids), eq(boardTaskSubscribers.userId, viewer))
        )
      for (const row of mine) subscribedIds.add(Number(row.taskId))
    }
  } catch (error) {
    // Сбой чтения (например, миграция 0060 ещё не применена) НЕ должен ломать
    // канбан: флаги подписок — необязательная деталь DTO.
    console.warn('[Boards] ⚠️ Не удалось прочитать флаги подписок на задачи:', error)
  }

  return { counts, subscribedIds }
}

/** Автоподписка: ошибка не должна ломать основную мутацию (комментарий) */
async function insertAutoTaskSubscriber(taskId: number, userId: number): Promise<void> {
  try {
    const id = Number(userId)
    if (!Number.isInteger(id) || id <= 0) return
    await insertTaskSubscriber(taskId, id, 'auto')
  } catch (error) {
    console.warn('[Boards] ⚠️ Не удалось автоматически подписать пользователя на задачу:', error)
  }
}

/**
 * Автор комментария автоматически становится подписчиком задачи (`source: 'auto'`):
 * он уже участвует в обсуждении — получает и дальнейшие события задачи.
 */
export async function autoSubscribeTaskCommentAuthor(
  taskId: number,
  userId: number
): Promise<void> {
  await insertAutoTaskSubscriber(taskId, userId)
}

