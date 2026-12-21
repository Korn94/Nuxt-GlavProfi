// server/api/permissions/matrix/users/[id].get.ts
/**
 * 📍 Эндпоинт: GET /api/permissions/matrix/users/[id]
 *
 * Назначение:
 * - Детальная матрица конкретного пользователя для экрана «Матрица доступа»:
 *   базовые права роли, override'ы, эффективные права и версия состояния
 *
 * ⚠️ Доступ: middleware уже проверил через PROTECTED_PATHS (settings.view)
 * ⚠️ Защита: права администратора может смотреть только администратор
 *
 * @returns { userId, userName, login, role, roleLabel, roleColor,
 *            basePermissions, overrides, effectivePermissions, version }
 */
import { defineEventHandler, getRouterParam, createError } from 'h3'
import { eq } from 'drizzle-orm'
import { db } from '../../../../db'
import { users } from '../../../../db/schema'
import { ensureCatalogPages, type DbUser } from '../../../../utils/permissions'
import { loadUserMatrixDetail } from '../../../../utils/permissions/matrix'
import {
  hasRequiredRoleLevel,
  ROLE_LABELS,
  ROLE_COLORS,
  type Role
} from 'shared/constants/roles'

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
  // 2. ID ИЗ URL
  // ============================================
  const idParam = getRouterParam(event, 'id')
  const targetUserId = Number.parseInt(idParam ?? '', 10)
  if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Некорректный формат ID (должно быть положительное число)'
    })
  }

  // ============================================
  // 3. ЦЕЛЕВОЙ ПОЛЬЗОВАТЕЛЬ
  // ============================================
  const [targetUser] = await db
    .select({
      id: users.id,
      name: users.name,
      login: users.login,
      role: users.role
    })
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1)

  if (!targetUser) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Пользователь не найден'
    })
  }

  // ============================================
  // 4. ЗАЩИТА: ПРАВА ADMIN СМОТРИТ ТОЛЬКО ADMIN
  // ============================================
  if (
    targetUser.role === 'admin' &&
    !hasRequiredRoleLevel(currentUser.role as Role, 'admin')
  ) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Только администратор может просматривать права администратора'
    })
  }

  // ============================================
  // 5. МАТРИЦА ПОЛЬЗОВАТЕЛЯ
  // ============================================
  await ensureCatalogPages()

  const targetRole = targetUser.role as Role
  const detail = await loadUserMatrixDetail(targetUserId, targetRole)

  return {
    userId: targetUser.id,
    userName: targetUser.name,
    login: targetUser.login,
    role: targetRole,
    roleLabel: ROLE_LABELS[targetRole] || targetRole,
    roleColor: ROLE_COLORS[targetRole] || '#6c757d',
    basePermissions: detail.basePermissions,
    overrides: detail.overrides,
    overrideMeta: detail.overrideMeta,
    effectivePermissions: detail.effectivePermissions,
    version: detail.version
  }
})
