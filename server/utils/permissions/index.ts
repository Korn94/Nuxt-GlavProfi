// server/utils/permissions/index.ts
/**
 * Основные функции системы прав доступа (серверная логика)
 *
 * Архитектура:
 * - Каталог разделов — shared/constants/permissions (PAGE_CATALOG) — источник истины
 * - Резолв прав — общий shared/utils/permissions (одна логика с клиентом)
 * - Права ролей: permissions_role_access
 * - Переопределения пользователей: permissions_user_overrides (null = наследовать)
 * - Кэш в памяти (5 мин TTL, но не дольше ближайшего expiresAt)
 *
 * Правило view:
 * - Любое действие (create/edit/delete/special) автоматически включает просмотр
 * - Раздел видим, если есть хотя бы одно право
 *
 * Импорт:
 *   import { hasUserPermission, getAllUserPermissions, ensureCatalogPages } from '~/server/utils/permissions'
 */
import { db } from '../../db'
import {
  permissionsPages,
  permissionsRoleAccess,
  permissionsUserOverrides,
  users
} from '../../db/schema'
import { eq, and, or, isNull, gt, sql } from 'drizzle-orm'
import { ROLE_LEVELS, hasRequiredRoleLevel, type Role } from 'shared/constants/roles'
import {
  PAGE_CATALOG,
  PERMISSION_FLAG_BY_ACTION,
  isValidPageSlug,
  type PageAction
} from 'shared/constants/permissions'
import {
  emptyPagePermissions,
  hasAnyPermission,
  parseMskDateTimeToMs,
  resolvePagePermissions,
  type PagePermissionsOverride
} from 'shared/utils/permissions'
import type {
  PagePermissions,
  UserPermissionsResponse
} from 'shared/types/permissions'

// ============================================
// ТИПЫ
// ============================================

export type DbUser = typeof users.$inferSelect

interface DbPagePermissionsRow {
  canView: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canSpecial: boolean
}

// ============================================
// КЭШИРОВАНИЕ (in-memory, до 5 минут)
// ============================================

interface CachedPermissions {
  permissions: UserPermissionsResponse
  timestamp: number
  /** Ближайший срок истечения override (ms) — TTL не должен его пережить */
  expiresAtMs: number | null
}

const permissionsCache = new Map<number, CachedPermissions>()
const CACHE_TTL = 5 * 60 * 1000

function rowToPermissions(row: DbPagePermissionsRow): PagePermissions {
  return {
    canView: row.canView,
    canCreate: row.canCreate,
    canEdit: row.canEdit,
    canDelete: row.canDelete,
    canSpecial: row.canSpecial
  }
}

// ============================================
// СИНХРОНИЗАЦИЯ СПРАВОЧНИКА РАЗДЕЛОВ
// ============================================

let catalogSyncPromise: Promise<void> | null = null
let lastCatalogSyncAt = 0
const CATALOG_SYNC_INTERVAL = 60 * 1000

/**
 * Синхронизировать таблицу permissions_pages с каталогом разделов:
 * - добавить отсутствующие slug'и
 * - обновить name/description/icon/order/hasCreate..hasSpecial/isActive по каталогу
 *
 * Нужна, чтобы FK (page_slug → permissions_pages.slug) при записи прав
 * всегда ссылался на существующую строку.
 */
export async function ensureCatalogPages(force = false): Promise<void> {
  const now = Date.now()
  if (!force && now - lastCatalogSyncAt < CATALOG_SYNC_INTERVAL) return
  if (catalogSyncPromise) return catalogSyncPromise

  catalogSyncPromise = (async () => {
    const existing = await db
      .select({
        id: permissionsPages.id,
        slug: permissionsPages.slug,
        name: permissionsPages.name,
        description: permissionsPages.description,
        icon: permissionsPages.icon,
        order: permissionsPages.order,
        hasCreate: permissionsPages.hasCreate,
        hasEdit: permissionsPages.hasEdit,
        hasDelete: permissionsPages.hasDelete,
        hasSpecial: permissionsPages.hasSpecial,
        isActive: permissionsPages.isActive
      })
      .from(permissionsPages)

    const existingMap = new Map(existing.map(row => [row.slug, row]))
    const toInsert: Array<typeof permissionsPages.$inferInsert> = []

    for (const entry of PAGE_CATALOG) {
      const desired = {
        name: entry.label,
        description: entry.description,
        icon: entry.icon,
        order: entry.order,
        hasCreate: entry.actions.includes('create'),
        hasEdit: entry.actions.includes('edit'),
        hasDelete: entry.actions.includes('delete'),
        hasSpecial: entry.actions.includes('special'),
        isActive: true
      }

      const current = existingMap.get(entry.slug)
      if (!current) {
        toInsert.push({ slug: entry.slug, ...desired, parentId: null })
        continue
      }

      const changed =
        current.name !== desired.name ||
        (current.description ?? null) !== desired.description ||
        (current.icon ?? null) !== desired.icon ||
        current.order !== desired.order ||
        current.hasCreate !== desired.hasCreate ||
        current.hasEdit !== desired.hasEdit ||
        current.hasDelete !== desired.hasDelete ||
        current.hasSpecial !== desired.hasSpecial ||
        current.isActive !== true

      if (changed) {
        await db.update(permissionsPages).set(desired).where(eq(permissionsPages.id, current.id))
      }
    }

    if (toInsert.length > 0) {
      await db.insert(permissionsPages).values(toInsert)
    }
  })()

  try {
    await catalogSyncPromise
    lastCatalogSyncAt = Date.now()
  } catch (error) {
    console.error('[Permissions] ❌ Ошибка синхронизации каталога разделов:', error)
    throw error
  } finally {
    catalogSyncPromise = null
  }
}
// ============================================
// ПОЛУЧЕНИЕ ВСЕХ ПРАВ ПОЛЬЗОВАТЕЛЯ
// ============================================

/**
 * Получить все права пользователя для всех разделов каталога
 *
 * 2 запроса к БД:
 * 1. Права роли пользователя
 * 2. Активные (не истёкшие) переопределения пользователя
 *
 * Результат кэшируется (TTL = min(5 мин, ближайший expiresAt)).
 * ⚠️ Возвращает ТОЛЬКО видимые разделы (есть хотя бы одно право)
 */
export async function getAllUserPermissions(user: DbUser): Promise<UserPermissionsResponse> {
  const now = Date.now()
  const cached = permissionsCache.get(user.id)

  if (
    cached &&
    now - cached.timestamp < CACHE_TTL &&
    (cached.expiresAtMs === null || now < cached.expiresAtMs)
  ) {
    return cached.permissions
  }

  const [roleAccessRows, overrideRows] = await Promise.all([
    db
      .select({
        pageSlug: permissionsRoleAccess.pageSlug,
        canView: permissionsRoleAccess.canView,
        canCreate: permissionsRoleAccess.canCreate,
        canEdit: permissionsRoleAccess.canEdit,
        canDelete: permissionsRoleAccess.canDelete,
        canSpecial: permissionsRoleAccess.canSpecial
      })
      .from(permissionsRoleAccess)
      .where(
        and(
          eq(permissionsRoleAccess.role, user.role as Role),
          eq(permissionsRoleAccess.isActive, true)
        )
      ),
    db
      .select({
        pageSlug: permissionsUserOverrides.pageSlug,
        canView: permissionsUserOverrides.canView,
        canCreate: permissionsUserOverrides.canCreate,
        canEdit: permissionsUserOverrides.canEdit,
        canDelete: permissionsUserOverrides.canDelete,
        canSpecial: permissionsUserOverrides.canSpecial,
        expiresAt: permissionsUserOverrides.expiresAt
      })
      .from(permissionsUserOverrides)
      .where(
        and(
          eq(permissionsUserOverrides.userId, user.id),
          eq(permissionsUserOverrides.isActive, true),
          or(
            isNull(permissionsUserOverrides.expiresAt),
            gt(permissionsUserOverrides.expiresAt, sql`NOW()`)
          )
        )
      )
  ])

  const roleMap = new Map<string, PagePermissions>()
  for (const row of roleAccessRows) {
    roleMap.set(row.pageSlug, rowToPermissions(row))
  }

  const overrideMap = new Map<string, PagePermissionsOverride>()
  let earliestExpiresAtMs: number | null = null

  for (const row of overrideRows) {
    overrideMap.set(row.pageSlug, {
      canView: row.canView,
      canCreate: row.canCreate,
      canEdit: row.canEdit,
      canDelete: row.canDelete,
      canSpecial: row.canSpecial
    })

    const expiresMs = parseMskDateTimeToMs(row.expiresAt)
    if (expiresMs !== null && (earliestExpiresAtMs === null || expiresMs < earliestExpiresAtMs)) {
      earliestExpiresAtMs = expiresMs
    }
  }

  const pages: Record<string, PagePermissions> = {}
  for (const entry of PAGE_CATALOG) {
    const effective = resolvePagePermissions(
      entry.slug,
      roleMap.get(entry.slug) ?? null,
      overrideMap.get(entry.slug) ?? null
    )
    if (hasAnyPermission(effective)) {
      pages[entry.slug] = effective
    }
  }

  const result: UserPermissionsResponse = {
    role: user.role,
    level: ROLE_LEVELS[user.role as Role] ?? 0,
    pages
  }

  permissionsCache.set(user.id, {
    permissions: result,
    timestamp: now,
    expiresAtMs: earliestExpiresAtMs
  })
  return result
}

// ============================================
// ПРАВА НА ОДНУ СТРАНИЦУ
// ============================================

/**
 * Получить эффективные права пользователя для конкретной страницы
 *
 * Приоритет:
 * 1. permissions_user_overrides (если есть и не истёк, null = наследовать)
 * 2. permissions_role_access (базовые права роли)
 * 3. Всё false
 */
export async function getUserPagePermissions(
  user: DbUser,
  pageSlug: string
): Promise<PagePermissions> {
  if (!isValidPageSlug(pageSlug)) {
    return emptyPagePermissions()
  }

  const [[roleAccess], [override]] = await Promise.all([
    db
      .select({
        canView: permissionsRoleAccess.canView,
        canCreate: permissionsRoleAccess.canCreate,
        canEdit: permissionsRoleAccess.canEdit,
        canDelete: permissionsRoleAccess.canDelete,
        canSpecial: permissionsRoleAccess.canSpecial
      })
      .from(permissionsRoleAccess)
      .where(
        and(
          eq(permissionsRoleAccess.role, user.role as Role),
          eq(permissionsRoleAccess.pageSlug, pageSlug),
          eq(permissionsRoleAccess.isActive, true)
        )
      )
      .limit(1),
    db
      .select({
        canView: permissionsUserOverrides.canView,
        canCreate: permissionsUserOverrides.canCreate,
        canEdit: permissionsUserOverrides.canEdit,
        canDelete: permissionsUserOverrides.canDelete,
        canSpecial: permissionsUserOverrides.canSpecial
      })
      .from(permissionsUserOverrides)
      .where(
        and(
          eq(permissionsUserOverrides.userId, user.id),
          eq(permissionsUserOverrides.pageSlug, pageSlug),
          eq(permissionsUserOverrides.isActive, true),
          or(
            isNull(permissionsUserOverrides.expiresAt),
            gt(permissionsUserOverrides.expiresAt, sql`NOW()`)
          )
        )
      )
      .limit(1)
  ])

  const effective = resolvePagePermissions(
    pageSlug,
    roleAccess ? rowToPermissions(roleAccess) : null,
    override ? { canView: override.canView, canCreate: override.canCreate, canEdit: override.canEdit, canDelete: override.canDelete, canSpecial: override.canSpecial } : null
  )

  return hasAnyPermission(effective) ? effective : emptyPagePermissions()
}

// ============================================
// ПРОВЕРКА ПРАВ (ЕДИНСТВЕННАЯ ФУНКЦИЯ)
// ============================================

/**
 * Проверить, имеет ли пользователь право на действие
 *
 * Единая логика: эффективные права страницы (роль + override) нормализованы
 * общим резолвером — любое действие включает просмотр.
 * Используется в middleware для проверки прав на endpoint.
 */
export async function hasUserPermission(
  user: DbUser,
  pageSlug: string,
  action: PageAction
): Promise<boolean> {
  const flag = PERMISSION_FLAG_BY_ACTION[action]
  if (!flag) return false

  const permissions = await getUserPagePermissions(user, pageSlug)
  return permissions[flag] === true
}

// ============================================
// СПИСОК ВИДИМЫХ СТРАНИЦ (для меню навигации)
// ============================================

/**
 * Получить список разделов, доступных пользователю для отображения в меню
 */
export async function getUserVisiblePages(user: DbUser): Promise<Array<{
  slug: string
  name: string
  icon: string | null
  order: number
}>> {
  const allPermissions = await getAllUserPermissions(user)

  return PAGE_CATALOG
    .filter(entry => entry.slug in allPermissions.pages)
    .map(entry => ({
      slug: entry.slug,
      name: entry.label,
      icon: entry.icon,
      order: entry.order
    }))
}

// ============================================
// ОТВЕТ API / ИНВАЛИДАЦИЯ КЭША
// ============================================

/**
 * Получить полный ответ прав пользователя для API
 */
export async function getUserPermissionsResponse(user: DbUser): Promise<UserPermissionsResponse> {
  return getAllUserPermissions(user)
}

/**
 * Инвалидировать кэш прав пользователя (вызывать после изменения прав)
 */
export function invalidatePermissionsCache(userId: number): void {
  permissionsCache.delete(userId)
}

/**
 * Инвалидировать кэш прав для ВСЕХ пользователей с определённой ролью
 */
export async function invalidatePermissionsCacheByRole(role: Role): Promise<{
  total: number
  invalidated: number
}> {
  const usersWithRole = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, role))

  let invalidatedCount = 0
  for (const user of usersWithRole) {
    if (permissionsCache.has(user.id)) {
      permissionsCache.delete(user.id)
      invalidatedCount++
    }
  }

  return { total: usersWithRole.length, invalidated: invalidatedCount }
}

// ============================================
// ЭКСПОРТ ИЗ SHARED (для обратной совместимости)
// ============================================

export { hasRequiredRoleLevel } from 'shared/constants/roles'
export { ROLE_LEVELS } from 'shared/constants/roles'
