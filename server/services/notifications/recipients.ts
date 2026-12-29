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
import { and, eq, isNull, ne } from 'drizzle-orm'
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

async function canSeeLeads(user: DbUser): Promise<boolean> {
  const { page, action } = LEAD_NOTIFICATION_PERMISSION
  const permissions = await getAllUserPermissions(user)
  const flag = PERMISSION_FLAG_BY_ACTION[action]
  return permissions.pages[page]?.[flag] === true
}

/** ID пользователей, которым нужно создать уведомление о заявке с сайта */
export async function getLeadNotificationRecipientIds(): Promise<number[]> {
  const candidates = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.isBlocked, false),
        isNull(users.deletedAt),
        ne(users.role, 'partner')
      )
    )

  const ids: number[] = []
  for (const candidate of candidates) {
    try {
      if (await canSeeLeads(candidate)) ids.push(candidate.id)
    } catch (error) {
      // Ошибка прав одного пользователя не должна срывать уведомление остальным
      console.warn(`[Notifications] ⚠️ Не удалось проверить права пользователя ${candidate.id}:`, error)
    }
  }
  return ids
}
