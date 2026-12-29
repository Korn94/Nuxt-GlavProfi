// server/services/notifications/recipients.ts
/**
 * Кто получает уведомления категории «Заявки».
 *
 * Политика в одном месте: право `leads:view` — строка «Заявки с сайта» в матрице
 * доступа (/cabinet/settings/permissions → группа «Система»). Галочка «Просмотр»
 * у роли или индивидуально у пользователя = получать уведомления о заявках.
 * По умолчанию право включено только у роли admin (server/utils/permissions/seed.ts).
 *
 * ⚠️ Ссылка уведомления ведёт в раздел «Онлайн» (/cabinet/online?session=…),
 * данные которого по-прежнему закрыты правом users:view (/api/online и
 * /api/visitors, см. server/middleware/auth.ts) — доступ к Онлайну выдаётся отдельно.
 *
 * Отсекаем: заблокированных, удалённых (soft-delete) и партнёров — у партнёров
 * свой кабинет, права CRM-разделов к ним не применяются.
 */
import { and, eq, inArray, isNull, ne } from 'drizzle-orm'
import { db } from '../../db'
import { users } from '../../db/schema'
import { getAllUserPermissions, type DbUser } from '../../utils/permissions'
import { PERMISSION_FLAG_BY_ACTION } from 'shared/constants/permissions'
import type { PageAction, PageSlug } from 'shared/constants/permissions'

/** Право-получатель заявок с сайта (строка «Заявки с сайта» в матрице доступа) */
export const LEAD_NOTIFICATION_PERMISSION: { page: PageSlug; action: PageAction } = {
  page: 'leads',
  action: 'view'
}

/**
 * Право-получатель уведомлений досок (строка «Доски» в матрице доступа).
 * Своих прав у доски нет: доступ ко всем доскам — право страницы `boards`.
 */
export const BOARD_NOTIFICATION_PERMISSION: { page: PageSlug; action: PageAction } = {
  page: 'boards',
  action: 'view'
}

async function hasPagePermission(
  user: DbUser,
  permission: { page: PageSlug; action: PageAction }
): Promise<boolean> {
  const permissions = await getAllUserPermissions(user)
  const flag = PERMISSION_FLAG_BY_ACTION[permission.action]
  return permissions.pages[permission.page]?.[flag] === true
}

/** Активные пользователи-кандидаты в получатели: не заблокированы, не удалены, не партнёры */
function activeUsersWhere() {
  return and(eq(users.isBlocked, false), isNull(users.deletedAt), ne(users.role, 'partner'))
}

/** ID пользователей, которым нужно создать уведомление о заявке с сайта */
export async function getLeadNotificationRecipientIds(): Promise<number[]> {
  const candidates = await db.select().from(users).where(activeUsersWhere())

  const ids: number[] = []
  for (const candidate of candidates) {
    try {
      if (await hasPagePermission(candidate, LEAD_NOTIFICATION_PERMISSION)) ids.push(candidate.id)
    } catch (error) {
      // Ошибка прав одного пользователя не должна срывать уведомление остальным
      console.warn(`[Notifications] ⚠️ Не удалось проверить права пользователя ${candidate.id}:`, error)
    }
  }
  return ids
}

/**
 * Отфильтровать кандидатов в получатели уведомлений досок:
 * активный пользователь (не заблокирован/не удалён/не партнёр) + право `boards:view`.
 * Если право отозвали — пользователь перестаёт получать уведомления досок,
 * даже если он всё ещё исполнитель задачи.
 */
export async function filterBoardNotificationRecipients(userIds: number[]): Promise<number[]> {
  const ids = [...new Set(userIds.map(Number).filter(id => Number.isFinite(id) && id > 0))]
  if (ids.length === 0) return []

  const candidates = await db
    .select()
    .from(users)
    .where(and(inArray(users.id, ids), activeUsersWhere()))

  const result: number[] = []
  for (const candidate of candidates) {
    try {
      if (await hasPagePermission(candidate, BOARD_NOTIFICATION_PERMISSION)) result.push(candidate.id)
    } catch (error) {
      console.warn(`[Notifications] ⚠️ Не удалось проверить права пользователя ${candidate.id}:`, error)
    }
  }
  return result
}
