// server/utils/permissions/matrix.ts
/**
 * 🧩 Хелперы матрицы доступа (используются пакетными эндпоинтами /api/permissions/matrix)
 *
 * Отвечают за:
 * - построение матрицы прав роли из строк БД (с нормализацией)
 * - построение карты override'ов пользователя
 * - вычисление версии состояния матрицы (для оптимистичной блокировки)
 * - резолв эффективной матрицы пользователя
 */
import { db } from '../../db'
import { permissionsRoleAccess, permissionsUserOverrides } from '../../db/schema'
import { eq, and, or, isNull, gt, sql } from 'drizzle-orm'
import { PAGE_CATALOG, type PageSlug } from 'shared/constants/permissions'
import type { Role } from 'shared/constants/roles'
import type { PagePermissions } from 'shared/types/permissions'
import {
  normalizePagePermissions,
  resolveEffectiveMatrix,
  type NullablePagePermissions
} from 'shared/utils/permissions'

// ============================================
// ТИПЫ
// ============================================

/** Минимальная строка матрицы (роль или override пользователя) */
export interface MatrixRow {
  pageSlug: string
  canView: boolean | null
  canCreate: boolean | null
  canEdit: boolean | null
  canDelete: boolean | null
  canSpecial: boolean | null
  isActive?: boolean | null
}

// ============================================
// ВЕРСИЯ СОСТОЯНИЯ
// ============================================

/**
 * Версия состояния матрицы: количество активных строк + хеш их содержимого.
 *
 * Хеш нужен, чтобы версия менялась при любом изменении содержимого
 * (datetime в БД имеет секундную точность, MAX(updatedAt) может совпасть).
 */
export function buildMatrixVersion(rows: MatrixRow[]): string {
  const active = rows.filter(row => row.isActive !== false)

  const parts = active
    .map(row => [
      row.pageSlug,
      row.canView === null ? '-' : row.canView ? '1' : '0',
      row.canCreate === null ? '-' : row.canCreate ? '1' : '0',
      row.canEdit === null ? '-' : row.canEdit ? '1' : '0',
      row.canDelete === null ? '-' : row.canDelete ? '1' : '0',
      row.canSpecial === null ? '-' : row.canSpecial ? '1' : '0'
    ].join(':'))
    .sort()

  const payload = parts.join('|')
  let hash = 5381
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash * 33) ^ payload.charCodeAt(i)) >>> 0
  }

  return `${active.length}-${hash.toString(36)}`
}

// ============================================
// ПОСТРОЕНИЕ МАТРИЦ
// ============================================

/**
 * Полная матрица прав роли (все разделы каталога, нормализованная)
 */
export function buildRoleMatrix(rows: MatrixRow[]): Record<PageSlug, PagePermissions> {
  const raw = new Map<string, PagePermissions>()

  for (const row of rows) {
    if (row.isActive === false) continue
    raw.set(row.pageSlug, {
      canView: row.canView === true,
      canCreate: row.canCreate === true,
      canEdit: row.canEdit === true,
      canDelete: row.canDelete === true,
      canSpecial: row.canSpecial === true
    })
  }

  const matrix = {} as Record<PageSlug, PagePermissions>
  for (const entry of PAGE_CATALOG) {
    matrix[entry.slug] = normalizePagePermissions(entry.slug, raw.get(entry.slug) ?? null)
  }
  return matrix
}

/**
 * Карта override'ов пользователя (slug → nullable-флаги)
 */
export function buildOverridesMap(rows: MatrixRow[]): Record<string, NullablePagePermissions> {
  const map: Record<string, NullablePagePermissions> = {}

  for (const row of rows) {
    if (row.isActive === false) continue
    map[row.pageSlug] = {
      canView: row.canView ?? null,
      canCreate: row.canCreate ?? null,
      canEdit: row.canEdit ?? null,
      canDelete: row.canDelete ?? null,
      canSpecial: row.canSpecial ?? null
    }
  }
  return map
}

// ============================================
// ЗАГРУЗКА ИЗ БД
// ============================================

/** Все строки прав роли (включая неактивные — для чистки дублей) */
export async function loadRoleAccessRows(role: Role) {
  return db
    .select({
      id: permissionsRoleAccess.id,
      role: permissionsRoleAccess.role,
      pageSlug: permissionsRoleAccess.pageSlug,
      canView: permissionsRoleAccess.canView,
      canCreate: permissionsRoleAccess.canCreate,
      canEdit: permissionsRoleAccess.canEdit,
      canDelete: permissionsRoleAccess.canDelete,
      canSpecial: permissionsRoleAccess.canSpecial,
      comment: permissionsRoleAccess.comment,
      updatedBy: permissionsRoleAccess.updatedBy,
      isActive: permissionsRoleAccess.isActive,
      updatedAt: permissionsRoleAccess.updatedAt
    })
    .from(permissionsRoleAccess)
    .where(eq(permissionsRoleAccess.role, role))
}

/** Полная матрица прав роли */
export async function loadRoleMatrix(role: Role): Promise<Record<PageSlug, PagePermissions>> {
  const rows = await loadRoleAccessRows(role)
  return buildRoleMatrix(rows)
}

/** Версия матрицы прав роли */
export async function getRoleMatrixVersion(role: Role): Promise<string> {
  const rows = await loadRoleAccessRows(role)
  return buildMatrixVersion(rows)
}

/** Активные (не истёкшие) override'ы пользователя */
export async function loadActiveUserOverrideRows(userId: number) {
  return db
    .select({
      id: permissionsUserOverrides.id,
      userId: permissionsUserOverrides.userId,
      pageSlug: permissionsUserOverrides.pageSlug,
      canView: permissionsUserOverrides.canView,
      canCreate: permissionsUserOverrides.canCreate,
      canEdit: permissionsUserOverrides.canEdit,
      canDelete: permissionsUserOverrides.canDelete,
      canSpecial: permissionsUserOverrides.canSpecial,
      reason: permissionsUserOverrides.reason,
      expiresAt: permissionsUserOverrides.expiresAt,
      createdBy: permissionsUserOverrides.createdBy,
      isActive: permissionsUserOverrides.isActive,
      updatedAt: permissionsUserOverrides.updatedAt
    })
    .from(permissionsUserOverrides)
    .where(
      and(
        eq(permissionsUserOverrides.userId, userId),
        eq(permissionsUserOverrides.isActive, true),
        or(
          isNull(permissionsUserOverrides.expiresAt),
          gt(permissionsUserOverrides.expiresAt, sql`NOW()`)
        )
      )
    )
}

/** Версия состояния override'ов пользователя */
export async function getUserMatrixVersion(userId: number): Promise<string> {
  const rows = await loadActiveUserOverrideRows(userId)
  return buildMatrixVersion(rows)
}

/** Детальная матрица пользователя: база роли + override'ы + эффективные права + версия */
export async function loadUserMatrixDetail(userId: number, role: Role) {
  const [roleRows, overrideRows] = await Promise.all([
    loadRoleAccessRows(role),
    loadActiveUserOverrideRows(userId)
  ])

  const basePermissions = buildRoleMatrix(roleRows)
  const overrides = buildOverridesMap(overrideRows)
  const effectivePermissions = resolveEffectiveMatrix(basePermissions, overrides)

  const overrideMeta: Record<string, { reason: string | null; expiresAt: string | null }> = {}
  for (const row of overrideRows) {
    if (row.isActive === false) continue
    overrideMeta[row.pageSlug] = {
      reason: row.reason ?? null,
      expiresAt: row.expiresAt ?? null
    }
  }

  return {
    basePermissions,
    overrides,
    overrideMeta,
    effectivePermissions,
    version: buildMatrixVersion(overrideRows)
  }
}
