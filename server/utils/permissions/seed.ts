// server/utils/permissions/seed.ts
/**
 * Данные для инициализации системы прав
 * Используется при первом запуске или миграции
 *
 * Архитектура:
 * - Каталог страниц (labels, icons, описания, порядок, поддерживаемые действия)
 *   живёт в shared/constants/permissions (PAGE_CATALOG) — единственный источник истины
 * - Матрица прав ролей — только здесь (бизнес-логика по умолчанию)
 *
 * Правило view: любое действие (create/edit/delete/special) автоматически
 * включает просмотр (canView нормализуется резолвером shared/utils/permissions).
 */
import { PAGE_CATALOG } from 'shared/constants/permissions'
import type { PageSeedData, RolePermissionsSeed } from 'shared/types/permissions'

// ============================================
// СТРАНИЦЫ СИСТЕМЫ (собирается из каталога shared)
// ============================================

/**
 * Массив страниц для seed.
 * Автоматически собирается из PAGE_CATALOG —
 * при добавлении новой страницы в PageSlugSchema она появится здесь.
 */
export const PERMISSIONS_PAGES_SEED: PageSeedData[] = PAGE_CATALOG.map(entry => ({
  slug: entry.slug,
  name: entry.label,
  description: entry.description,
  icon: entry.icon,
  order: entry.order,
  hasCreate: entry.actions.includes('create'),
  hasEdit: entry.actions.includes('edit'),
  hasDelete: entry.actions.includes('delete'),
  hasSpecial: entry.actions.includes('special')
}))

// ============================================
// ПРАВА ПО РОЛЯМ (ДЕФОЛТНЫЕ)
// ============================================

/**
 * Матрица прав ролей по умолчанию.
 *
 * Логика:
 * - admin: полный доступ ко всему функционалу.
 * - foreman: доступ только к подневке (daily-work) для учёта смен.
 * - manager, master, worker, partner: доступ закрыт ко всем разделам.
 *
 * Если раздел отсутствует в объекте роли, все права по умолчанию false,
 * и раздел автоматически скрывается из меню.
 */
export const ROLE_PERMISSIONS_SEED: RolePermissionsSeed = {
  admin: {
    dashboard: { canView: true },
    objects: { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true },
    boards: { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true },
    operations: { canView: true, canCreate: true, canEdit: true, canDelete: true },
    materials: { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true },
    works: { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true },
    'daily-work': { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true },
    contractors: { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true },
    partners: { canView: true, canCreate: true, canEdit: true, canDelete: true },
    portfolio: { canView: true, canCreate: true, canEdit: true, canDelete: true },
    price: { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true },
    users: { canView: true, canCreate: true, canEdit: true, canDelete: true },
    online: { canView: true },
    // Получатели заявок с сайта (уведомления категории «Заявки»): единственное право раздела — view
    leads: { canView: true },
    settings: { canView: true, canEdit: true },
    test: { canView: true }
  },

  manager: {}, // Доступ закрыт ко всему

  foreman: {
    // Прораб может только отмечать подневку (создавать, просматривать и редактировать).
    // Спец. операции подневки (журнал изменений, ставки) — не для прораба.
    'daily-work': { canView: true, canCreate: true, canEdit: true, canSpecial: true }
  },

  master: {}, // Доступ закрыт ко всему

  worker: {}, // Доступ закрыт ко всему

  partner: {}  // Партнёр — доступ только к своему кабинету (через роль, не через права страниц)
}
