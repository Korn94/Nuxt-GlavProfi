// server/services/boards/subscribers.ts
/**
 * 👥 Подписки на доски задач (таблица `board_subscribers`).
 *
 * Подписка = пользователь «следит» за доской (колокольчик в шапке доски) и
 * получает её события помимо персональных (исполнитель / автор задачи).
 * Аудиторию уведомлений расширяет `boardSubscribersProvider`
 * (`server/services/notifications/board/audience.ts`), гейт — настройка доски
 * `subscriptions.notifySubscribers`.
 *
 * Точки входа:
 * - `setBoardSubscription` — своя подписка (колокольчик, `PUT /api/boards/:id/subscription`);
 * - `listBoardSubscribers` / `addBoardSubscriber` / `removeBoardSubscriber` —
 *   управление списком в настройках доски (право `boards:edit` на мутации);
 * - `listMyBoardSubscriptions` — «Мои подписки» в личных настройках;
 * - `autoSubscribeBoardCreator` / `autoSubscribeTaskCreator` — автоподписка
 *   (создатель доски; автор задачи при `subscriptions.autoSubscribeCreator`);
 * - `getSubscriberFlags` — `isSubscribed`/`subscribersCount` для `BoardDto`.
 *
 * ⚠️ Подписка ≠ настройки уведомлений: тонкая настройка типов по конкретной
 * доске живёт в `user_notification_prefs` (scope `board:<id>`).
 * ⚠️ Автоподписка и любые ошибки подписок НЕ должны ломать основную мутацию
 * (создание задачи/доски): в автоподписке исключение ловится внутри.
 */
import { createError } from 'h3'
import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import { db } from '../../db'
import { boardFolders, boardSubscribers, boards, users } from '../../db/schema'
import type { BoardSettings } from 'shared/types/boardSettings'
import type {
  BoardSubscriberAddInput,
  BoardSubscriberAddResponse,
  BoardSubscriberDto,
  BoardSubscriberRemoveResponse,
  BoardSubscriberSource,
  BoardSubscribersResponse,
  BoardSubscriptionDto,
  BoardSubscriptionUpdateResponse
} from 'shared/types/boardSubscriptions'

function notFound(message: string): never {
  throw createError({ statusCode: 404, statusMessage: message })
}

/** Доска существует (иначе 404) */
async function requireBoardExists(boardId: number): Promise<void> {
  const [row] = await db
    .select({ id: boards.id })
    .from(boards)
    .where(eq(boards.id, boardId))
    .limit(1)
  if (!row) notFound('Доска не найдена')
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

/** Строка подписчика + карточка пользователя */
const subscriberColumns = {
  userId: boardSubscribers.userId,
  name: users.name,
  login: users.login,
  role: users.role,
  source: boardSubscribers.source,
  createdAt: boardSubscribers.createdAt
}

function mapSubscriberRow(row: {
  userId: number | null
  name: string | null
  login: string | null
  role: string | null
  source: string | null
  createdAt: string | Date | null
}): BoardSubscriberDto {
  return {
    userId: Number(row.userId),
    name: row.name ?? 'Пользователь',
    login: row.login ?? '',
    role: row.role ?? '',
    source: row.source === 'auto' ? 'auto' : 'manual',
    createdAt: row.createdAt ? String(row.createdAt) : null
  }
}

/** Подписчики доски (по дате подписки) */
async function selectBoardSubscribers(boardId: number): Promise<BoardSubscriberDto[]> {
  const rows = await db
    .select(subscriberColumns)
    .from(boardSubscribers)
    .leftJoin(users, eq(boardSubscribers.userId, users.id))
    .where(eq(boardSubscribers.boardId, boardId))
    .orderBy(asc(boardSubscribers.createdAt), asc(boardSubscribers.id))
  return rows.map(mapSubscriberRow)
}

/** Количество подписчиков доски */
export async function countBoardSubscribers(boardId: number): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(boardSubscribers)
    .where(eq(boardSubscribers.boardId, boardId))
  return Number(row?.total) || 0
}

/** Список подписчиков доски (панель настроек доски) */
export async function listBoardSubscribers(boardId: number): Promise<BoardSubscribersResponse> {
  await requireBoardExists(boardId)
  const items = await selectBoardSubscribers(boardId)
  return { items, total: items.length }
}

/** Вставить подписку (идемпотентно: повтор не создаёт дубль и не меняет `source`) */
async function insertBoardSubscriber(
  boardId: number,
  userId: number,
  source: BoardSubscriberSource
): Promise<void> {
  await db
    .insert(boardSubscribers)
    .ignore()
    .values({ boardId, userId, source })
}

/** Удалить подписку (идемпотентно) */
async function deleteBoardSubscriber(boardId: number, userId: number): Promise<void> {
  await db
    .delete(boardSubscribers)
    .where(and(eq(boardSubscribers.boardId, boardId), eq(boardSubscribers.userId, userId)))
}

/**
 * Добавить подписчика в настройках доски (право `boards:edit` проверяет ручка).
 * Повторное добавление идемпотентно — возвращается текущая запись.
 */
export async function addBoardSubscriber(
  boardId: number,
  input: BoardSubscriberAddInput
): Promise<BoardSubscriberAddResponse> {
  await requireBoardExists(boardId)
  await requireSubscriberUser(input.userId)
  await insertBoardSubscriber(boardId, input.userId, 'manual')

  const items = await selectBoardSubscribers(boardId)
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

/** Убрать подписчика (настройки доски — право `boards:edit`) */
export async function removeBoardSubscriber(
  boardId: number,
  userId: number
): Promise<BoardSubscriberRemoveResponse> {
  await requireBoardExists(boardId)
  await deleteBoardSubscriber(boardId, userId)
  return { total: await countBoardSubscribers(boardId) }
}

/**
 * Своя подписка: подписаться / отписаться (колокольчик в шапке доски).
 * `userId` — из JWT (свои данные), повторный вызов идемпотентен.
 */
export async function setBoardSubscription(
  boardId: number,
  userId: number,
  subscribed: boolean
): Promise<BoardSubscriptionUpdateResponse> {
  await requireBoardExists(boardId)
  if (subscribed) await insertBoardSubscriber(boardId, userId, 'manual')
  else await deleteBoardSubscriber(boardId, userId)
  return { subscribed, subscribersCount: await countBoardSubscribers(boardId) }
}

/** «Мои подписки»: доски, на которые подписан пользователь (личные настройки) */
export async function listMyBoardSubscriptions(userId: number): Promise<BoardSubscriptionDto[]> {
  const rows = await db
    .select({
      boardId: boards.id,
      boardName: boards.name,
      folderId: boards.folderId,
      folderName: boardFolders.name,
      createdAt: boardSubscribers.createdAt
    })
    .from(boardSubscribers)
    .innerJoin(boards, eq(boardSubscribers.boardId, boards.id))
    .leftJoin(boardFolders, eq(boards.folderId, boardFolders.id))
    .where(eq(boardSubscribers.userId, userId))
    .orderBy(asc(boards.name), asc(boards.id))

  return rows.map(row => ({
    boardId: Number(row.boardId),
    boardName: row.boardName ?? 'Без названия',
    folderId: Number(row.folderId),
    folderName: row.folderName ?? null,
    createdAt: row.createdAt ? String(row.createdAt) : null
  }))
}

/**
 * Флаги подписок для DTO досок (одна выборка на список):
 * - `counts` — количество подписчиков по каждой доске;
 * - `subscribedIds` — доски, на которые подписан `viewerId` (может не быть).
 */
export async function getSubscriberFlags(
  boardIds: number[],
  viewerId?: number | null
): Promise<{ counts: Map<number, number>; subscribedIds: Set<number> }> {
  const counts = new Map<number, number>()
  const subscribedIds = new Set<number>()

  const ids = [...new Set(boardIds.map(Number).filter(id => Number.isInteger(id) && id > 0))]
  if (ids.length === 0) return { counts, subscribedIds }

  const countRows = await db
    .select({ boardId: boardSubscribers.boardId, total: sql<number>`COUNT(*)` })
    .from(boardSubscribers)
    .where(inArray(boardSubscribers.boardId, ids))
    .groupBy(boardSubscribers.boardId)
  for (const row of countRows) counts.set(Number(row.boardId), Number(row.total) || 0)

  const viewer = Number(viewerId)
  if (Number.isInteger(viewer) && viewer > 0) {
    const mine = await db
      .select({ boardId: boardSubscribers.boardId })
      .from(boardSubscribers)
      .where(and(inArray(boardSubscribers.boardId, ids), eq(boardSubscribers.userId, viewer)))
    for (const row of mine) subscribedIds.add(Number(row.boardId))
  }

  return { counts, subscribedIds }
}

/** Автоподписка: ошибка не должна ломать основную мутацию */
async function insertAutoSubscriber(boardId: number, userId: number): Promise<void> {
  try {
    const id = Number(userId)
    if (!Number.isInteger(id) || id <= 0) return
    await insertBoardSubscriber(boardId, id, 'auto')
  } catch (error) {
    console.warn('[Boards] ⚠️ Не удалось автоматически подписать пользователя на доску:', error)
  }
}

/** Создатель новой доски автоматически становится её подписчиком */
export async function autoSubscribeBoardCreator(boardId: number, userId: number): Promise<void> {
  await insertAutoSubscriber(boardId, userId)
}

/**
 * Автор задачи автоматически подписывается на доску — если включена настройка
 * доски `subscriptions.autoSubscribeCreator` (дефолт — включена).
 */
export async function autoSubscribeTaskCreator(
  boardId: number,
  userId: number,
  settings: BoardSettings
): Promise<void> {
  if (!settings.subscriptions.autoSubscribeCreator) return
  await insertAutoSubscriber(boardId, userId)
}
