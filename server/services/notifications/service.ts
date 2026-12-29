// server/services/notifications/service.ts
/**
 * 🔔 Сервис центра уведомлений кабинета (таблица user_notifications).
 *
 * Модель: одна строка на получателя (fan-out при создании).
 * - «Прочитать всё» = один UPDATE по (user_id, read_at IS NULL [AND category]);
 * - счётчик непрочитанных = один SELECT ... GROUP BY category;
 * - «Перейти» и «прочитано при клике» одинаковы для всех категорий.
 *
 * ⚠️ Сырые события аналитики (site_visitor_events) сюда не смешиваются:
 * уведомление о заявке хранит снимок нужных полей (payload) и мягкую ссылку
 * на визит (source_type + source_id).
 *
 * Как добавить новую категорию/тип (например доски):
 * 1. Категория уже есть в NOTIFICATION_CATEGORIES ('boards'), тип — в NOTIFICATION_TYPES.
 * 2. В месте события (сервер) вызвать createForUsers({ userIds, category: 'boards',
 *    type: NOTIFICATION_TYPES.BOARD_TASK_ASSIGNED, title, body?, link?, payload? }).
 *    link — внутренний путь кабинета, например `/cabinet/boards?task=<id>`.
 * Клиент (вкладки, счётчики, «прочитать всё в разделе») подхватит новое автоматически.
 */
import { createError } from 'h3'
import { and, desc, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm'
import { db } from '../../db'
import { userNotifications } from '../../db/schema'
import { formatMySQLDate } from '../../utils/sessions'
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_TYPES,
  type NotificationCategory
} from 'shared/constants/notifications'
import type {
  NotificationDto,
  NotificationListResponse,
  NotificationPayload,
  NotificationReadAllResponse,
  NotificationReadResponse,
  NotificationUnreadCounts
} from 'shared/types/notifications'
import { buildSiteLeadNotification, type SiteLeadInput } from './siteLead'
import { getLeadNotificationRecipientIds } from './recipients'
import { emitNotificationCreated } from './emit'

type NotificationRow = typeof userNotifications.$inferSelect

/** Сколько дней храним прочитанные уведомления (чистит server/plugins/cleanup.ts) */
export const NOTIFICATIONS_RETENTION_DAYS = 90

// ============================================
// КОНВЕРТАЦИЯ
// ============================================

/**
 * datetime в режиме string хранит локальное время без зоны (процесс в МСК) —
 * тот же приём, что в server/utils/visitorStorage.ts.
 */
function toIso(value: string | null | undefined): string | null {
  if (!value) return null
  const parsed = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

export function toNotificationDto(row: NotificationRow): NotificationDto {
  return {
    id: row.id,
    category: row.category,
    type: row.type,
    title: row.title,
    body: row.body ?? null,
    link: row.link ?? null,
    payload: (row.payload as NotificationPayload | null) ?? null,
    sourceType: row.sourceType ?? null,
    sourceId: row.sourceId ?? null,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
    readAt: toIso(row.readAt)
  }
}

function emptyUnreadCounts(): NotificationUnreadCounts {
  const byCategory = {} as Record<NotificationCategory, number>
  for (const category of NOTIFICATION_CATEGORIES) byCategory[category] = 0
  return { all: 0, byCategory }
}

// ============================================
// ЧТЕНИЕ
// ============================================

/** Счётчики непрочитанных: всего и по категориям */
export async function getUnreadCounts(userId: number): Promise<NotificationUnreadCounts> {
  const counts = emptyUnreadCounts()

  const rows = await db
    .select({
      category: userNotifications.category,
      unread: sql<number>`COUNT(*)`
    })
    .from(userNotifications)
    .where(and(eq(userNotifications.userId, userId), isNull(userNotifications.readAt)))
    .groupBy(userNotifications.category)

  for (const row of rows) {
    const unread = Number(row.unread) || 0
    counts.byCategory[row.category] += unread
    counts.all += unread
  }

  return counts
}

export interface ListNotificationsParams {
  userId: number
  /** Категория-фильтр; null/undefined — все уведомления */
  category?: NotificationCategory | null
  limit: number
  offset: number
}

/** Лента уведомлений пользователя (постранично) + счётчики непрочитанных */
export async function listForUser(params: ListNotificationsParams): Promise<NotificationListResponse> {
  const { userId, category, limit, offset } = params

  const where = category
    ? and(eq(userNotifications.userId, userId), eq(userNotifications.category, category))
    : eq(userNotifications.userId, userId)

  const [rows, totalRows, unread] = await Promise.all([
    db
      .select()
      .from(userNotifications)
      .where(where)
      .orderBy(desc(userNotifications.createdAt), desc(userNotifications.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: sql<number>`COUNT(*)` }).from(userNotifications).where(where),
    getUnreadCounts(userId)
  ])

  return {
    items: rows.map(toNotificationDto),
    total: Number(totalRows[0]?.total) || 0,
    unread
  }
}

// ============================================
// СОЗДАНИЕ
// ============================================

export interface CreateNotificationInput {
  /** Получатели (одна строка на каждого) */
  userIds: number[]
  category: NotificationCategory
  /** Тип события, см. NOTIFICATION_TYPES */
  type: string
  title: string
  body?: string | null
  link?: string | null
  payload?: NotificationPayload | null
  sourceType?: string | null
  sourceId?: string | null
  /** Ключ идемпотентности: повтор с тем же ключом не создаст дубль получателю */
  dedupeKey?: string | null
}

/**
 * Создать уведомление для списка пользователей.
 * Возвращает фактически созданные уведомления (дубли по dedupeKey отбрасываются
 * уникальным индексом) и пушит их в socket-комнаты получателей.
 */
export async function createForUsers(input: CreateNotificationInput): Promise<NotificationDto[]> {
  const allUserIds = [
    ...new Set(
      input.userIds
        .map(id => Number(id))
        .filter(id => Number.isFinite(id) && id > 0)
    )
  ]
  if (allUserIds.length === 0) return []

  // Идемпотентность: получателей, у которых уведомление с таким dedupeKey уже есть,
  // не вставляем и не пушим повторно (двойной клик/ретрай не должен дублировать
  // ни строку в БД, ни socket-событие, ни счётчик непрочитанных на клиенте).
  let userIds = allUserIds
  if (input.dedupeKey) {
    const existing = await db
      .select({ userId: userNotifications.userId })
      .from(userNotifications)
      .where(
        and(
          inArray(userNotifications.userId, allUserIds),
          eq(userNotifications.dedupeKey, input.dedupeKey)
        )
      )
    const alreadyNotified = new Set(existing.map(row => row.userId))
    userIds = allUserIds.filter(id => !alreadyNotified.has(id))
    if (userIds.length === 0) return []
  }

  const createdAt = formatMySQLDate(new Date())
  const values = userIds.map(userId => ({
    userId,
    category: input.category,
    type: input.type,
    title: input.title,
    body: input.body ?? null,
    link: input.link ?? null,
    payload: input.payload ?? null,
    sourceType: input.sourceType ?? null,
    sourceId: input.sourceId ?? null,
    dedupeKey: input.dedupeKey ?? null,
    createdAt,
    readAt: null
  }))

  // ON DUPLICATE KEY UPDATE с no-op — страховка от гонки (параллельный запрос
  // с тем же dedupe_key): уникальный индекс user_id + dedupe_key не даст дубль
  // и не уронит пакетную вставку.
  await db
    .insert(userNotifications)
    .values(values)
    .onDuplicateKeyUpdate({ set: { dedupeKey: sql`${userNotifications.dedupeKey}` } })

  // Забираем фактически созданные строки — их отдаём в socket-пуш
  const createdWhere = input.dedupeKey
    ? and(inArray(userNotifications.userId, userIds), eq(userNotifications.dedupeKey, input.dedupeKey))
    : and(
        inArray(userNotifications.userId, userIds),
        eq(userNotifications.createdAt, createdAt),
        eq(userNotifications.type, input.type)
      )

  const created = await db.select().from(userNotifications).where(createdWhere)
  const dtos = created.map(toNotificationDto)

  created.forEach((row, index) => {
    const dto = dtos[index]
    if (dto) emitNotificationCreated(row.userId, dto)
  })

  return dtos
}

/**
 * Уведомить получателей о заявке с сайта (форма из /api/send-message).
 * Возвращает количество созданных уведомлений.
 */
export async function notifySiteLead(input: SiteLeadInput): Promise<number> {
  const draft = buildSiteLeadNotification(input)
  const userIds = await getLeadNotificationRecipientIds()
  if (userIds.length === 0) return 0

  const created = await createForUsers({
    userIds,
    category: 'leads',
    type: NOTIFICATION_TYPES.LEAD_FORM_SUBMIT,
    title: draft.title,
    body: draft.body,
    link: draft.link,
    payload: draft.payload,
    // Мягкая ссылка на визит: session_id = session_id в site_visitor_events
    sourceType: 'site_visit',
    sourceId: input.sessionId ? String(input.sessionId).slice(0, 64) : null,
    dedupeKey: draft.dedupeKey
  })

  return created.length
}

// ============================================
// ПРОЧИТАНО
// ============================================

/** Отметить одно уведомление прочитанным (только своё) */
export async function markRead(userId: number, id: number): Promise<NotificationReadResponse> {
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 404, statusMessage: 'Уведомление не найдено' })
  }

  const [row] = await db
    .select()
    .from(userNotifications)
    .where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId)))
    .limit(1)

  if (!row) {
    throw createError({ statusCode: 404, statusMessage: 'Уведомление не найдено' })
  }

  if (!row.readAt) {
    const readAt = formatMySQLDate(new Date())
    await db
      .update(userNotifications)
      .set({ readAt })
      .where(
        and(
          eq(userNotifications.id, id),
          eq(userNotifications.userId, userId),
          isNull(userNotifications.readAt)
        )
      )
    row.readAt = readAt
  }

  return { item: toNotificationDto(row), unread: await getUnreadCounts(userId) }
}

/** Отметить прочитанными все уведомления пользователя (или только категории) */
export async function markAllRead(
  userId: number,
  category?: NotificationCategory | null
): Promise<NotificationReadAllResponse> {
  const conditions = [eq(userNotifications.userId, userId), isNull(userNotifications.readAt)]
  if (category) conditions.push(eq(userNotifications.category, category))

  const result = await db
    .update(userNotifications)
    .set({ readAt: formatMySQLDate(new Date()) })
    .where(and(...conditions))

  const updated = Number((result as any)?.[0]?.affectedRows ?? 0)
  return { updated, unread: await getUnreadCounts(userId) }
}

// ============================================
// ГИГИЕНА
// ============================================

/** Удалить прочитанные уведомления старше N дней (дневная очистка) */
export async function cleanupOldReadNotifications(
  olderThanDays: number = NOTIFICATIONS_RETENTION_DAYS
): Promise<number> {
  const border = formatMySQLDate(new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000))

  const result = await db
    .delete(userNotifications)
    .where(and(isNotNull(userNotifications.readAt), lt(userNotifications.createdAt, border)))

  return Number((result as any)?.[0]?.affectedRows ?? 0)
}
