// server/services/notifications/recipients.ts
/**
 * Кто получает уведомления категории «Заявки».
 *
 * Политика в одном месте: заявки с сайта видят те же сотрудники, у кого есть
 * право users:view — это аудитория раздела «Онлайн» (там же посетители и визиты;
 * /api/online и /api/visitors закрыты тем же правом, см. server/middleware/auth.ts).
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

/** Право, дающее доступ к заявкам с сайта (и к уведомлениям о них) */
export const LEAD_NOTIFICATION_PERMISSION: { page: PageSlug; action: PageAction } = {
  page: 'users',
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
