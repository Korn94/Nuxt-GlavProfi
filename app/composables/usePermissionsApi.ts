// app/composables/usePermissionsApi.ts
/**
 * API клиент для системы прав доступа
 * Использует useApi() для автоматической передачи JWT и обработки ошибок
 *
 * Экран «Матрица доступа» работает через пакетные эндпоинты:
 * - GET  /api/permissions/matrix              — обзор (роли + пользователи)
 * - GET  /api/permissions/matrix/users/[id]   — детальная матрица пользователя
 * - PUT  /api/permissions/matrix              — пакетное сохранение изменений
 *
 * Также используются:
 * - POST /api/permissions/roles/[role]/reset — сброс прав роли к дефолту
 * - POST /api/permissions/roles/copy         — копирование прав между ролями
 */
import type { PagePermissions } from 'shared/types/permissions'
import type { NullablePagePermissions } from 'shared/utils/permissions'
import { useApi } from './useApi'

// ============================================
// ТИПЫ ОТВЕТА API
// ============================================

export interface MatrixRole {
  role: string
  label: string
  color: string
  level: number
  userCount: number
  permissions: Record<string, PagePermissions>
  version: string
}

export interface MatrixUserSummary {
  id: number
  name: string
  login: string
  role: string
  roleLabel: string
  roleColor: string
  overridesCount: number
}

export interface PermissionMatrixOverview {
  roles: MatrixRole[]
  users: MatrixUserSummary[]
  updatedAt: string
}

export interface OverrideMeta {
  reason: string | null
  expiresAt: string | null
}

export interface MatrixUserDetail {
  userId: number
  userName: string
  login: string
  role: string
  roleLabel: string
  roleColor: string
  basePermissions: Record<string, PagePermissions>
  overrides: Record<string, NullablePagePermissions>
  overrideMeta: Record<string, OverrideMeta>
  effectivePermissions: Record<string, PagePermissions>
  version: string
}

export interface MatrixRoleChange {
  pageSlug: string
  permissions: PagePermissions
}

export interface MatrixUserOverrideChange {
  pageSlug: string
  override: (NullablePagePermissions & {
    reason?: string | null
    expiresAt?: string | null
  }) | null
}

export interface PermissionMatrixSavePayload {
  target: { type: 'role'; role: string } | { type: 'user'; userId: number }
  baseVersion?: string | null
  changes: Array<MatrixRoleChange | MatrixUserOverrideChange>
}

export interface PermissionMatrixSaveResult {
  target: { type: 'role'; role: string } | { type: 'user'; userId: number }
  version: string
  changedPages: string[]
  inserted: number
  updated: number
  deleted: number
  invalidatedUsers: number
  disconnectedUsers: number
  criticalPages: string[]
  message: string
}

// ============================================
// ПАКЕТНЫЕ ФУНКЦИИ МАТРИЦЫ
// ============================================

/**
 * Обзор матрицы доступа: роли с правами + список пользователей
 */
export async function fetchPermissionMatrix(): Promise<PermissionMatrixOverview> {
  const api = useApi()
  return await api.get<PermissionMatrixOverview>('/api/permissions/matrix')
}

/**
 * Детальная матрица пользователя (база роли + override'ы + эффективные права)
 */
export async function fetchPermissionMatrixUser(userId: number): Promise<MatrixUserDetail> {
  const api = useApi()
  return await api.get<MatrixUserDetail>(`/api/permissions/matrix/users/${userId}`)
}

/**
 * Пакетное сохранение изменений матрицы (роль или пользователь)
 */
export async function savePermissionMatrix(
  payload: PermissionMatrixSavePayload
): Promise<PermissionMatrixSaveResult> {
  const api = useApi()
  return await api.put<PermissionMatrixSaveResult>(
    '/api/permissions/matrix',
    payload as unknown as Record<string, any>
  )
}

// ============================================
// ОПЕРАЦИИ НАД РОЛЯМИ
// ============================================

/**
 * Сбросить права роли к дефолтным значениям
 */
export async function resetRolePermissions(role: string): Promise<{
  role: string
  roleLabel: string
  resetCount: number
  previousCount: number
  invalidatedUsers: number
  disconnectedUsers: number
  message: string
}> {
  const api = useApi()
  return await api.post(`/api/permissions/roles/${role}/reset`)
}

/**
 * Скопировать права из одной роли в другую
 */
export async function copyRolePermissions(from: string, to: string): Promise<{
  from: string
  to: string
  fromLabel: string
  toLabel: string
  copiedCount: number
  previousCount: number
  invalidatedUsers: number
  disconnectedUsers: number
  message: string
}> {
  const api = useApi()
  return await api.post('/api/permissions/roles/copy', { from, to })
}
