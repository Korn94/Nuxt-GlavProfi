// server/api/permissions/matrix/index.put.ts
/**
 * 📍 Эндпоинт: PUT /api/permissions/matrix
 *
 * Назначение:
 * - Пакетное сохранение изменений матрицы доступа (роль или пользователь)
 * - Единая точка записи прав: нормализация view, версионирование, сокеты
 *
 * ⚠️ Доступ: middleware уже проверил через PROTECTED_PATHS (settings.edit)
 * ⚠️ Защиты:
 *   - роль admin / пользователь с ролью admin меняет только admin
 *   - нельзя отозвать у себя доступ к разделу «Настройки»
 *   - оптимистичная блокировка по baseVersion (409 при конфликте)
 *
 * Логика:
 * 1. Валидация body (validatePermissionMatrix)
 * 2. Синхронизация справочника разделов (ensureCatalogPages)
 * 3. Проверка baseVersion (409 при расхождении)
 * 4. Расчёт эффективных матриц до/после (критичные отзывы, самозащита)
 * 5. Транзакция: select существующих строк → update/insert (без onDuplicateKeyUpdate,
 *    т.к. индексы в БД неуникальные), дубли удаляются
 * 6. Инвалидация кэша прав
 * 7. Сокеты: критичный отзыв → force disconnect, иначе permissions:changed
 *
 * @body { target, baseVersion?, changes: [{ pageSlug, permissions? | override? }] }
 * @returns { target, version, changedPages, inserted, updated, deleted,
 *            invalidatedUsers, disconnectedUsers, criticalPages, message }
 */
import { defineEventHandler, readBody, createError } from 'h3'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '../../../db'
import {
  users,
  permissionsRoleAccess,
  permissionsUserOverrides
} from '../../../db/schema'
import {
  ensureCatalogPages,
  invalidatePermissionsCache,
  invalidatePermissionsCacheByRole,
  type DbUser
} from '../../../utils/permissions'
import {
  buildMatrixVersion,
  buildOverridesMap,
  buildRoleMatrix,
  getRoleMatrixVersion,
  getUserMatrixVersion,
  loadActiveUserOverrideRows,
  loadRoleAccessRows
} from '../../../utils/permissions/matrix'
import { validatePermissionMatrix } from '../../../utils/permissions/validators'
import { hasRequiredRoleLevel, ROLE_LABELS, type Role } from 'shared/constants/roles'
import type { PageSlug } from 'shared/constants/permissions'
import {
  findCriticalRevocations,
  isOverrideExpired,
  isOverrideEmpty,
  normalizeMskDateTime,
  normalizeOverride,
  normalizePagePermissions,
  resolveEffectiveMatrix,
  type NullablePagePermissions
} from 'shared/utils/permissions'
import type { PagePermissions } from 'shared/types/permissions'
import { getIO } from '../../../socket/common'
import { getRoleRoomName } from '../../../socket/utils'
import { forceDisconnectRole } from '../../../socket'
import {
  forceDisconnectUserWithReason,
  notifyUserPermissionsChanged
} from '../../../socket/handlers/user'

// ============================================
// ХЕЛПЕРЫ
// ============================================

/**
 * Проверить актуальность baseVersion (оптимистичная блокировка)
 */
function assertBaseVersion(baseVersion: string | null | undefined, currentVersion: string): void {
  if (baseVersion === null || baseVersion === undefined) return
  if (baseVersion !== currentVersion) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Права доступа были изменены другим администратором. Обновите данные и повторите попытку.',
      data: { code: 'MATRIX_VERSION_CONFLICT', version: currentVersion }
    })
  }
}

/**
 * Запретить самоотзыв доступа к разделу «Настройки»
 */
function assertNotSelfRevoke(
  before: Record<string, PagePermissions | undefined>,
  after: Record<string, PagePermissions | undefined>,
  message: string
): void {
  const beforeSettings = before.settings
  const afterSettings = after.settings
  if (beforeSettings?.canEdit === true && afterSettings?.canEdit !== true) {
    throw createError({ statusCode: 400, statusMessage: message })
  }
}

// ============================================
// ОБРАБОТЧИК
// ============================================

/** Действует ли строка override (активна и не истекла) */
function rowIsEffective(row: { isActive: boolean | null; expiresAt: string | null }): boolean {
  if (row.isActive !== true) return false
  return !isOverrideExpired(row.expiresAt)
}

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
  // 2. ВАЛИДАЦИЯ ТЕЛА ЗАПРОСА
  // ============================================
  const body = await readBody(event)
  const validated = validatePermissionMatrix(body)
  const { target, baseVersion, changes } = validated

  // ============================================
  // 3. СИНХРОНИЗАЦИЯ СПРАВОЧНИКА РАЗДЕЛОВ
  // ============================================
  await ensureCatalogPages()

  const isAdminUser = hasRequiredRoleLevel(currentUser.role as Role, 'admin')
  const changedPages = changes.map(change => change.pageSlug)
  const io = getIO()

  // ============================================
  // 4. ВЕТКА «РОЛЬ»
  // ============================================
  if (target.type === 'role') {
    const role = target.role

    if (role === 'admin' && !isAdminUser) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Только администратор может изменять права роли admin'
      })
    }

    const roleRows = await loadRoleAccessRows(role)
    assertBaseVersion(baseVersion, buildMatrixVersion(roleRows))

    const beforeMatrix = buildRoleMatrix(roleRows)
    const afterMatrix: Record<PageSlug, PagePermissions> = { ...beforeMatrix }

    for (const change of changes) {
      afterMatrix[change.pageSlug] = normalizePagePermissions(change.pageSlug, change.permissions)
    }

    // Самозащита: нельзя отозвать у себя доступ к настройкам
    if (currentUser.role === role) {
      const overrides = buildOverridesMap(await loadActiveUserOverrideRows(currentUser.id))
      const beforeSelf = resolveEffectiveMatrix(beforeMatrix, overrides)
      const afterSelf = resolveEffectiveMatrix(afterMatrix, overrides)
      assertNotSelfRevoke(
        beforeSelf,
        afterSelf,
        'Нельзя отозвать у себя доступ к разделу «Настройки» — попросите другого администратора'
      )
    }

    const criticalPages = findCriticalRevocations(beforeMatrix, afterMatrix)

    const writeResult = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(permissionsRoleAccess)
        .where(
          and(
            eq(permissionsRoleAccess.role, role),
            inArray(permissionsRoleAccess.pageSlug, changedPages)
          )
        )

      const rowsBySlug = new Map<string, typeof existingRows>()
      for (const row of existingRows) {
        const list = rowsBySlug.get(row.pageSlug) ?? []
        list.push(row)
        rowsBySlug.set(row.pageSlug, list)
      }

      let inserted = 0
      let updated = 0
      let deleted = 0

      for (const change of changes) {
        const perms = afterMatrix[change.pageSlug]
        if (!perms) continue

        const rows = (rowsBySlug.get(change.pageSlug) ?? [])
          .slice()
          .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.id - b.id)
        const [primary, ...duplicates] = rows

        if (!primary) {
          await tx.insert(permissionsRoleAccess).values({
            role,
            pageSlug: change.pageSlug,
            canView: perms.canView,
            canCreate: perms.canCreate,
            canEdit: perms.canEdit,
            canDelete: perms.canDelete,
            canSpecial: perms.canSpecial,
            comment: `Обновлено администратором ${currentUser.name}`,
            updatedBy: currentUser.id,
            isActive: true
          })
          inserted++
          continue
        }

        await tx
          .update(permissionsRoleAccess)
          .set({
            canView: perms.canView,
            canCreate: perms.canCreate,
            canEdit: perms.canEdit,
            canDelete: perms.canDelete,
            canSpecial: perms.canSpecial,
            comment: `Обновлено администратором ${currentUser.name}`,
            updatedBy: currentUser.id,
            isActive: true,
            updatedAt: new Date()
          })
          .where(eq(permissionsRoleAccess.id, primary.id))
        updated++

        if (duplicates.length > 0) {
          await tx
            .delete(permissionsRoleAccess)
            .where(inArray(permissionsRoleAccess.id, duplicates.map(row => row.id)))
          deleted += duplicates.length
        }
      }

      return { inserted, updated, deleted }
    })

    // Инвалидация кэша и новая версия
    const invalidation = await invalidatePermissionsCacheByRole(role)
    const newVersion = await getRoleMatrixVersion(role)

    // Сокеты
    let disconnectedUsers = 0
    if (io) {
      if (criticalPages.length > 0) {
        disconnectedUsers = forceDisconnectRole(
          io,
          role,
          `Права роли «${ROLE_LABELS[role]}» были существенно изменены. Необходимо войти заново.`
        )
      } else {
        io.to(getRoleRoomName(role)).emit('permissions:changed', {
          reason: `Администратор ${currentUser.name} обновил права роли «${ROLE_LABELS[role]}»`,
          changedPages,
          requireRelogin: false,
          timestamp: new Date().toISOString()
        })
      }
    }

    console.log(
      `[Права] ✅ ${currentUser.name} (ID: ${currentUser.id}) обновил права роли «${ROLE_LABELS[role]}»: ` +
      `страниц ${changes.length}, вставлено ${writeResult.inserted}, обновлено ${writeResult.updated}, ` +
      `удалено ${writeResult.deleted}, критичных отзывов ${criticalPages.length}`
    )

    return {
      target,
      version: newVersion,
      changedPages,
      inserted: writeResult.inserted,
      updated: writeResult.updated,
      deleted: writeResult.deleted,
      invalidatedUsers: invalidation.invalidated,
      disconnectedUsers,
      criticalPages,
      message: criticalPages.length > 0
        ? `Права роли «${ROLE_LABELS[role]}» сохранены. Пользователи роли отключены из-за потери доступа к критичным разделам (${criticalPages.join(', ')}).`
        : `Права роли «${ROLE_LABELS[role]}» сохранены (${changes.length}).`
    }
  }
  // ============================================
  // 5. ВЕТКА «ПОЛЬЗОВАТЕЛЬ» (переопределения)
  // ============================================
  const targetUserId = target.userId

  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1)

  if (!targetUser) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Пользователь не найден'
    })
  }

  if (targetUser.role === 'admin' && !isAdminUser) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Только администратор может изменять права администратора'
    })
  }

  const targetRole = targetUser.role as Role

  const [roleRows, currentOverrideRows] = await Promise.all([
    loadRoleAccessRows(targetRole),
    loadActiveUserOverrideRows(targetUserId)
  ])

  assertBaseVersion(baseVersion, buildMatrixVersion(currentOverrideRows))

  const baseMatrix = buildRoleMatrix(roleRows)
  const beforeOverrides = buildOverridesMap(currentOverrideRows)
  const afterOverrides: Record<string, NullablePagePermissions> = {}

  for (const [slug, override] of Object.entries(beforeOverrides)) {
    afterOverrides[slug] = { ...override }
  }

  for (const change of changes) {
    const requested = change.override
    if (requested === null || requested === undefined) {
      delete afterOverrides[change.pageSlug]
      continue
    }
    const normalized = normalizeOverride(change.pageSlug, requested)
    if (isOverrideEmpty(normalized)) {
      delete afterOverrides[change.pageSlug]
    } else {
      afterOverrides[change.pageSlug] = normalized
    }
  }

  const beforeEffective = resolveEffectiveMatrix(baseMatrix, beforeOverrides)
  const afterEffective = resolveEffectiveMatrix(baseMatrix, afterOverrides)
  const criticalPages = findCriticalRevocations(beforeEffective, afterEffective)

  // Самозащита: нельзя отозвать у себя право редактировать настройки
  if (Number(targetUserId) === Number(currentUser.id)) {
    assertNotSelfRevoke(
      beforeEffective,
      afterEffective,
      'Нельзя отозвать у себя право редактировать раздел «Настройки»'
    )
  }

  const writeResult = await db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(permissionsUserOverrides)
      .where(
        and(
          eq(permissionsUserOverrides.userId, targetUserId),
          inArray(permissionsUserOverrides.pageSlug, changedPages)
        )
      )

    const rowsBySlug = new Map<string, typeof existingRows>()
    for (const row of existingRows) {
      const list = rowsBySlug.get(row.pageSlug) ?? []
      list.push(row)
      rowsBySlug.set(row.pageSlug, list)
    }

    let inserted = 0
    let updated = 0
    let deleted = 0

    for (const change of changes) {
      const rows = (rowsBySlug.get(change.pageSlug) ?? [])
        .slice()
        .sort((a, b) => Number(rowIsEffective(b)) - Number(rowIsEffective(a)) || a.id - b.id)
      const [primary, ...duplicates] = rows
      const primaryIsEffective = primary ? rowIsEffective(primary) : false
      const requested = change.override
      const normalized = requested ? normalizeOverride(change.pageSlug, requested) : null

      // Пустой override (или явный null) — удаляем строку (возврат к правам роли)
      if (!normalized || isOverrideEmpty(normalized)) {
        if (rows.length > 0) {
          await tx
            .delete(permissionsUserOverrides)
            .where(inArray(permissionsUserOverrides.id, rows.map(row => row.id)))
          deleted += rows.length
        }
        continue
      }

      const reason = requested?.reason !== undefined
        ? (requested.reason ? requested.reason : null)
        : (primaryIsEffective ? (primary?.reason ?? null) : null)

      let expiresAt: string | null = primaryIsEffective ? (primary?.expiresAt ?? null) : null
      if (requested?.expiresAt !== undefined) {
        if (requested.expiresAt === null || requested.expiresAt === '') {
          expiresAt = null
        } else {
          const normalizedDate = normalizeMskDateTime(requested.expiresAt)
          if (!normalizedDate) {
            throw createError({
              statusCode: 400,
              statusMessage: `Некорректный формат даты окончания для страницы «${change.pageSlug}»`
            })
          }
          expiresAt = normalizedDate
        }
      }

      if (!primary) {
        await tx.insert(permissionsUserOverrides).values({
          userId: targetUserId,
          pageSlug: change.pageSlug,
          canView: normalized.canView,
          canCreate: normalized.canCreate,
          canEdit: normalized.canEdit,
          canDelete: normalized.canDelete,
          canSpecial: normalized.canSpecial,
          reason,
          expiresAt,
          createdBy: currentUser.id,
          isActive: true
        })
        inserted++
        continue
      }

      await tx
        .update(permissionsUserOverrides)
        .set({
          canView: normalized.canView,
          canCreate: normalized.canCreate,
          canEdit: normalized.canEdit,
          canDelete: normalized.canDelete,
          canSpecial: normalized.canSpecial,
          reason,
          expiresAt,
          isActive: true,
          updatedAt: new Date()
        })
        .where(eq(permissionsUserOverrides.id, primary.id))
      updated++

      if (duplicates.length > 0) {
        await tx
          .delete(permissionsUserOverrides)
          .where(inArray(permissionsUserOverrides.id, duplicates.map(row => row.id)))
        deleted += duplicates.length
      }
    }

    return { inserted, updated, deleted }
  })

  // Инвалидация кэша и новая версия
  invalidatePermissionsCache(targetUserId)
  const newVersion = await getUserMatrixVersion(targetUserId)

  // Сокеты
  let disconnectedUsers = 0
  if (io) {
    if (criticalPages.length > 0) {
      await forceDisconnectUserWithReason(
        io,
        targetUserId,
        `Ваши права доступа были существенно изменены администратором ${currentUser.name}. Необходимо войти в систему заново.`
      )
      disconnectedUsers = 1
    } else {
      await notifyUserPermissionsChanged(io, targetUserId, {
        reason: `Администратор ${currentUser.name} обновил ваши права доступа`,
        changedPages,
        requireRelogin: false
      })
    }
  }

  console.log(
    `[Права] ✅ ${currentUser.name} (ID: ${currentUser.id}) обновил override'ы ` +
    `пользователя «${targetUser.name}» (ID: ${targetUserId}): страниц ${changes.length}, ` +
    `вставлено ${writeResult.inserted}, обновлено ${writeResult.updated}, удалено ${writeResult.deleted}, ` +
    `критичных отзывов ${criticalPages.length}`
  )

  return {
    target,
    version: newVersion,
    changedPages,
    inserted: writeResult.inserted,
    updated: writeResult.updated,
    deleted: writeResult.deleted,
    invalidatedUsers: 1,
    disconnectedUsers,
    criticalPages,
    message: criticalPages.length > 0
      ? `Изменения сохранены. Пользователь отключён от системы из-за потери доступа к критичным разделам (${criticalPages.join(', ')}).`
      : `Изменения сохранены для пользователя «${targetUser.name}».`
  }
})
