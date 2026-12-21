// server/api/permissions/matrix/index.get.ts
/**
 * 📍 Эндпоинт: GET /api/permissions/matrix
 *
 * Назначение:
 * - Обзор для экрана «Матрица доступа»: все роли с полной матрицей прав
 *   и версией состояния + список пользователей (для левой панели)
 *
 * ⚠️ Доступ: middleware уже проверил через PROTECTED_PATHS (settings.view)
 *
 * Особенности:
 * - Каталог разделов — shared/constants/permissions (источник истины)
 * - Права ролей нормализуются общим резолвером (любое действие включает просмотр)
 * - version — для оптимистичной блокировки при сохранении (PUT /matrix)
 *
 * @returns { roles: MatrixRole[], users: MatrixUser[] }
 */
import { defineEventHandler, createError } from 'h3'
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm'
import { db } from '../../../db'
import {
  users,
  permissionsRoleAccess,
  permissionsUserOverrides
} from '../../../db/schema'
import { ensureCatalogPages, type DbUser } from '../../../utils/permissions'
import { buildMatrixVersion, buildRoleMatrix } from '../../../utils/permissions/matrix'
import {
  VALID_ROLES,
  ROLE_LEVELS,
  ROLE_LABELS,
  ROLE_COLORS,
  type Role
} from 'shared/constants/roles'
import type { PagePermissions } from 'shared/types/permissions'

export default defineEventHandler(async (event) => {
  // ============================================
  // 1. ТЕКУЩИЙ ПОЛЬЗОВАТЕЛЬ
  // ============================================
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Не удалось получить данные текущего пользователя'
    })
  }

  // ============================================
  // 2. СИНХРОНИЗАЦИЯ СПРАВОЧНИКА РАЗДЕЛОВ (каталог — источник истины)
  // ============================================
  await ensureCatalogPages()

  // ============================================
  // 3. ЗАГРУЗКА ДАННЫХ (параллельно)
  // ============================================
  const [allRoleRows, userCounts, usersList, overrideCounts] = await Promise.all([
    db
      .select({
        role: permissionsRoleAccess.role,
        pageSlug: permissionsRoleAccess.pageSlug,
        canView: permissionsRoleAccess.canView,
        canCreate: permissionsRoleAccess.canCreate,
        canEdit: permissionsRoleAccess.canEdit,
        canDelete: permissionsRoleAccess.canDelete,
        canSpecial: permissionsRoleAccess.canSpecial,
        isActive: permissionsRoleAccess.isActive
      })
      .from(permissionsRoleAccess)
      .where(eq(permissionsRoleAccess.isActive, true)),
    db
      .select({ role: users.role, count: sql<number>`COUNT(*)` })
      .from(users)
      .groupBy(users.role),
    db
      .select({
        id: users.id,
        name: users.name,
        login: users.login,
        role: users.role
      })
      .from(users)
      .orderBy(users.name),
    db
      .select({
        userId: permissionsUserOverrides.userId,
        count: sql<number>`COUNT(DISTINCT ${permissionsUserOverrides.pageSlug})`
      })
      .from(permissionsUserOverrides)
      .where(
        and(
          eq(permissionsUserOverrides.isActive, true),
          or(
            isNull(permissionsUserOverrides.expiresAt),
            gt(permissionsUserOverrides.expiresAt, sql`NOW()`)
          )
        )
      )
      .groupBy(permissionsUserOverrides.userId)
  ])

  // ============================================
  // 4. МАТРИЦЫ РОЛЕЙ
  // ============================================
  const roleRowsMap = new Map<string, typeof allRoleRows>()
  for (const row of allRoleRows) {
    const list = roleRowsMap.get(row.role) ?? []
    list.push(row)
    roleRowsMap.set(row.role, list)
  }

  const userCountMap = new Map(userCounts.map(row => [row.role, Number(row.count)]))

  const roles = VALID_ROLES.map(role => {
    const rows = roleRowsMap.get(role) ?? []
    const permissions: Record<string, PagePermissions> = buildRoleMatrix(rows)
    return {
      role,
      label: ROLE_LABELS[role],
      color: ROLE_COLORS[role],
      level: ROLE_LEVELS[role],
      userCount: userCountMap.get(role) ?? 0,
      permissions,
      version: buildMatrixVersion(rows)
    }
  }).sort((a, b) => b.level - a.level)

  // ============================================
  // 5. СПИСОК ПОЛЬЗОВАТЕЛЕЙ
  // ============================================
  const overrideCountMap = new Map(overrideCounts.map(row => [Number(row.userId), Number(row.count)]))

  const usersPayload = usersList.map(user => {
    const role = user.role as Role
    return {
      id: user.id,
      name: user.name,
      login: user.login,
      role,
      roleLabel: ROLE_LABELS[role] || user.role,
      roleColor: ROLE_COLORS[role] || '#6c757d',
      overridesCount: overrideCountMap.get(Number(user.id)) ?? 0
    }
  })

  return {
    roles,
    users: usersPayload,
    updatedAt: new Date().toISOString()
  }
})
