// shared/utils/permissions.ts
/**
 * 🧮 Единый резолвер прав доступа (используется и клиентом, и сервером)
 *
 * Правила:
 * 1. Любое действие (create/edit/delete/special) автоматически включает просмотр:
 *    canView = canView || canCreate || canEdit || canDelete || canSpecial
 * 2. Действия, не поддерживаемые страницей, всегда false (обрезаются).
 * 3. Override пользователя: null/undefined = наследовать от роли.
 */
import {
  ACTION_BY_PERMISSION_FLAG,
  CRITICAL_PAGES,
  PAGE_CATALOG,
  PERMISSION_FLAGS,
  getSupportedActions,
  isValidPageSlug,
  type PageAction,
  type PageSlug,
  type PermissionFlag
} from '../constants/permissions'
import type { PagePermissions } from '../types/permissions'

// ============================================
// ТИПЫ
// ============================================

/** Переопределение прав пользователя (null/undefined = наследовать от роли) */
export interface PagePermissionsOverride {
  canView?: boolean | null
  canCreate?: boolean | null
  canEdit?: boolean | null
  canDelete?: boolean | null
  canSpecial?: boolean | null
}

/** Переопределение с явными null (то, что хранится в БД) */
export type NullablePagePermissions = Record<PermissionFlag, boolean | null>

// ============================================
// БАЗОВЫЕ ХЕЛПЕРЫ
// ============================================

/** Пустые права страницы */
export function emptyPagePermissions(): PagePermissions {
  return {
    canView: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canSpecial: false
  }
}

/** Пустое переопределение (всё наследуется) */
export function emptyNullablePagePermissions(): NullablePagePermissions {
  return {
    canView: null,
    canCreate: null,
    canEdit: null,
    canDelete: null,
    canSpecial: null
  }
}

/** Есть ли у страницы хотя бы одно право (она видима) */
export function hasAnyPermission(perms: PagePermissions | null | undefined): boolean {
  if (!perms) return false
  return PERMISSION_FLAGS.some(flag => perms[flag] === true)
}

/**
 * Нормализовать права страницы:
 * - обрезать неподдерживаемые страницей действия
 * - любое действие включает просмотр
 */
export function normalizePagePermissions(
  pageSlug: string,
  input: Partial<PagePermissions> | null | undefined
): PagePermissions {
  const supported = getSupportedActions(pageSlug as PageSlug)
  const source = input ?? {}

  const canCreate = supported.includes('create') && source.canCreate === true
  const canEdit = supported.includes('edit') && source.canEdit === true
  const canDelete = supported.includes('delete') && source.canDelete === true
  const canSpecial = supported.includes('special') && source.canSpecial === true
  const hasAction = canCreate || canEdit || canDelete || canSpecial
  const canViewExplicit = supported.includes('view') && source.canView === true

  return {
    canView: canViewExplicit || hasAction,
    canCreate,
    canEdit,
    canDelete,
    canSpecial
  }
}

/** Резолв эффективных прав страницы: роль + override пользователя */
export function resolvePagePermissions(
  pageSlug: string,
  base: PagePermissions | null | undefined,
  override?: PagePermissionsOverride | null
): PagePermissions {
  const rolePerms = base ?? emptyPagePermissions()
  const merged: Partial<PagePermissions> = {
    canView: override?.canView ?? rolePerms.canView,
    canCreate: override?.canCreate ?? rolePerms.canCreate,
    canEdit: override?.canEdit ?? rolePerms.canEdit,
    canDelete: override?.canDelete ?? rolePerms.canDelete,
    canSpecial: override?.canSpecial ?? rolePerms.canSpecial
  }
  return normalizePagePermissions(pageSlug, merged)
}

/** Сравнить права страницы */
export function pagePermissionsEqual(
  a: Partial<PagePermissions> | null | undefined,
  b: Partial<PagePermissions> | null | undefined
): boolean {
  return PERMISSION_FLAGS.every(flag => (a?.[flag] ?? false) === (b?.[flag] ?? false))
}

/** Список флагов, которые отличаются */
export function diffPagePermissions(
  before: Partial<PagePermissions> | null | undefined,
  after: Partial<PagePermissions> | null | undefined
): PermissionFlag[] {
  return PERMISSION_FLAGS.filter(flag => (before?.[flag] ?? false) !== (after?.[flag] ?? false))
}

// ============================================
// ПЕРЕОПРЕДЕЛЕНИЯ (override пользователя)
// ============================================

/** Нормализовать override: неподдерживаемые действия → null (наследовать) */
export function normalizeOverride(
  pageSlug: string,
  override: PagePermissionsOverride | null | undefined
): NullablePagePermissions {
  const supported = getSupportedActions(pageSlug as PageSlug)
  const result = emptyNullablePagePermissions()
  if (!override) return result

  for (const flag of PERMISSION_FLAGS) {
    const action = ACTION_BY_PERMISSION_FLAG[flag]
    const value = override[flag]
    if (value === undefined || value === null) {
      result[flag] = null
      continue
    }
    result[flag] = supported.includes(action) ? value : null
  }
  return result
}

/** Пустой ли override (все флаги наследуются) */
export function isOverrideEmpty(override: NullablePagePermissions | null | undefined): boolean {
  if (!override) return true
  return PERMISSION_FLAGS.every(flag => override[flag] === null || override[flag] === undefined)
}

/** Сравнить два override */
export function nullablePermissionsEqual(
  a: Partial<NullablePagePermissions> | null | undefined,
  b: Partial<NullablePagePermissions> | null | undefined
): boolean {
  return PERMISSION_FLAGS.every(flag => (a?.[flag] ?? null) === (b?.[flag] ?? null))
}

/** Флаги, которые отличаются в override */
export function diffNullablePermissions(
  before: Partial<NullablePagePermissions> | null | undefined,
  after: Partial<NullablePagePermissions> | null | undefined
): PermissionFlag[] {
  return PERMISSION_FLAGS.filter(flag => (before?.[flag] ?? null) !== (after?.[flag] ?? null))
}

// ============================================
// МАТРИЦЫ
// ============================================

/** Полная пустая матрица прав по всему каталогу */
export function emptyPermissionsMatrix(): Record<PageSlug, PagePermissions> {
  const matrix = {} as Record<PageSlug, PagePermissions>
  for (const entry of PAGE_CATALOG) {
    matrix[entry.slug] = emptyPagePermissions()
  }
  return matrix
}

/** Резолв эффективной матрицы пользователя (роль + override'ы) */
export function resolveEffectiveMatrix(
  base: Record<string, PagePermissions | undefined> | null | undefined,
  overrides: Record<string, PagePermissionsOverride | undefined> | null | undefined
): Record<PageSlug, PagePermissions> {
  const matrix = {} as Record<PageSlug, PagePermissions>
  for (const entry of PAGE_CATALOG) {
    matrix[entry.slug] = resolvePagePermissions(
      entry.slug,
      base?.[entry.slug] ?? null,
      overrides?.[entry.slug] ?? null
    )
  }
  return matrix
}

/** Критичные страницы, потерявшие доступ (было >0 действий, стало 0) */
export function findCriticalRevocations(
  before: Record<string, PagePermissions | undefined> | null | undefined,
  after: Record<string, PagePermissions | undefined> | null | undefined
): string[] {
  return (CRITICAL_PAGES as readonly string[]).filter(slug =>
    hasAnyPermission(before?.[slug]) && !hasAnyPermission(after?.[slug])
  )
}

// ============================================
// РАБОТА С ДАТАМИ MSK (БД хранит datetime в MSK)
// ============================================

const MSK_OFFSET_MS = 3 * 60 * 60 * 1000

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** epoch-ms → строка MSK `YYYY-MM-DD HH:mm:ss` */
function epochMsToMskString(ms: number): string {
  const msk = new Date(ms + MSK_OFFSET_MS)
  return `${msk.getUTCFullYear()}-${pad2(msk.getUTCMonth() + 1)}-${pad2(msk.getUTCDate())} ` +
    `${pad2(msk.getUTCHours())}:${pad2(msk.getUTCMinutes())}:${pad2(msk.getUTCSeconds())}`
}

/** Строка MSK (`YYYY-MM-DD HH:mm:ss`) → epoch ms */
export function parseMskDateTimeToMs(value: string | null | undefined): number | null {
  if (!value) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value.trim())
  if (!match) return null
  const [, y, mo, d, h, mi, s] = match
  return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? '0')) - MSK_OFFSET_MS
}

/**
 * Нормализовать дату окончания override к MSK-строке `YYYY-MM-DD HH:mm:ss`
 * - ISO с зоной (Z / +03:00) → перевод в MSK
 * - локальная строка без зоны → считается MSK
 */
export function normalizeMskDateTime(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const raw = String(value).trim()
  if (!raw) return null

  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const ms = new Date(raw).getTime()
    if (Number.isNaN(ms)) return null
    return epochMsToMskString(ms)
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(raw)
  if (!match) return null
  const [, y, mo, d, h, mi, s] = match
  return `${y}-${mo}-${d} ${h}:${mi}:${s ?? '00'}`
}

/** Показать MSK-дату в человекочитаемом виде `DD.MM.YYYY HH:mm` */
export function formatMskDateTime(value: string | null | undefined): string {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(value).trim())
  if (!match) return String(value)
  const [, y, mo, d, h, mi] = match
  return `${d}.${mo}.${y} ${h}:${mi}`
}

/** Значение для `input[type=datetime-local]` из MSK-строки БД */
export function toDateTimeLocalValue(value: string | null | undefined): string {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(value).trim())
  if (!match) return ''
  const [, y, mo, d, h, mi] = match
  return `${y}-${mo}-${d}T${h}:${mi}`
}

/** Истёк ли срок действия override (MSK-строка) относительно текущего момента */
export function isOverrideExpired(value: string | null | undefined, nowMs: number = Date.now()): boolean {
  const ms = parseMskDateTimeToMs(value)
  if (ms === null) return false
  return ms <= nowMs
}

/** Валиден ли slug страницы (реэкспорт для удобства) */
export { isValidPageSlug }
