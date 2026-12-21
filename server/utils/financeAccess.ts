// server/utils/financeAccess.ts
/**
 * 💰 Финансовый контур — серверный резолвер доступа к финансам.
 *
 * Единственное место, где решается «видит ли пользователь деньги компании».
 * Решение принимается ТОЛЬКО по роли (`FINANCE_ROLES`), а не по матрице прав
 * страниц — ошибочно выданное `objects.view` не открывает финансы.
 *
 * Fail-closed: неизвестная роль / ошибка → финансов нет.
 *
 * Что такое «свои финансы» (НЕ закрываются контуром):
 * - `/api/contractors/me/*`, `/api/contractors/me/agreements/*` — контрагент
 *   видит только свои суммы (ID берётся из event.context.user);
 * - `/api/works/agreements/mine` — договорённости только текущего контрагента;
 * - `/api/partner/me` — личный кабинет партнёра;
 * - `/api/works/daily-work/*` — подневка (прораб видит ставки и суммы).
 *
 * Задел на будущее: `objectIds` — точечно разрешённые объекты (для выдачи
 * доступа отдельному прорабу). Сейчас всегда пустой, но все проверки уже
 * идут через `canSeeObjectFinances()`, поэтому гранты добавляются без
 * переписывания эндпоинтов.
 */
import type { H3Event } from 'h3'
import { isFinanceRole, FINANCE_ROLES } from 'shared/constants/finance'
import { hasUserPermission, type DbUser } from './permissions'

// ============================================
// ТИПЫ
// ============================================

export interface FinanceSelf {
  type: string
  id: number
}

export interface FinanceAccess {
  /** Видит финансы всей компании (все объекты, сводные балансы, чужие суммы) */
  all: boolean
  /**
   * Точечно разрешённые объекты, когда `all === false`.
   * Сейчас всегда пустой Set — задел под гранты прорабу.
   */
  objectIds: ReadonlySet<number>
  /** Свой контрагент (мастер/рабочий/прораб/офис) — для self-эндпоинтов */
  self: FinanceSelf | null
  /** Партнёр — доступ только к своему кабинету */
  partnerId: number | null
}

// ============================================
// РЕЗОЛВЕР
// ============================================

function denyAll(): FinanceAccess {
  return { all: false, objectIds: new Set<number>(), self: null, partnerId: null }
}

/**
 * Определить финансовый доступ пользователя.
 *
 * ⚠️ Fail-closed: любая неопределённость (нет пользователя, неизвестная роль,
 * ошибка) → `all: false`.
 */
export function resolveFinanceAccess(user: DbUser | null | undefined): FinanceAccess {
  if (!user || !user.id) return denyAll()

  return {
    all: isFinanceRole(user.role),
    objectIds: new Set<number>(),
    self: user.contractorType && Number(user.contractorId || 0) > 0
      ? { type: String(user.contractorType), id: Number(user.contractorId) }
      : null,
    partnerId: user.role === 'partner' ? Number(user.id) : null
  }
}

/** Короткая проверка: видит ли пользователь финансы компании целиком. */
export function hasFinanceAccess(user: DbUser | null | undefined): boolean {
  return resolveFinanceAccess(user).all
}

/**
 * Видит ли пользователь финансы конкретного объекта.
 * `all` → да; иначе — только если объект в точечных грантах.
 */
export function canSeeObjectFinances(access: FinanceAccess, objectId: number | null | undefined): boolean {
  if (!access || !access.all) {
    const id = Number(objectId || 0)
    return id > 0 && access?.objectIds.has(id) === true
  }
  return true
}

/**
 * Доступ к финансам из h3-события (кэшируется на `event.context`).
 * Используется в хендлерах для санитайзинга ответов.
 */
export function getEventFinanceAccess(event: H3Event): FinanceAccess {
  const ctx = event.context as Record<string, any>
  if (!ctx._financeAccess) {
    ctx._financeAccess = resolveFinanceAccess(ctx.user as DbUser | undefined)
  }
  return ctx._financeAccess as FinanceAccess
}

/**
 * Удобный хелпер для хендлеров: видны ли деньги в этом запросе.
 */
export function eventCanSeeAllFinances(event: H3Event): boolean {
  return getEventFinanceAccess(event).all
}

// ============================================
// ТРЕБОВАНИЯ ДЛЯ MIDDLEWARE
// ============================================

/**
 * Комбинированное требование для чисто финансовых эндпоинтов:
 * нужно И право на действие со страницей, И финансовая роль.
 *
 * Пример: `'/api/objects/[id]/budget'` GET → `financeGuard('objects', 'view')`.
 *
 * Возвращает функцию для `PathRequirement { type: 'custom', value }`.
 */
export function financeGuard(pageSlug: string, action: 'view' | 'create' | 'edit' | 'delete' | 'special') {
  return async (user: DbUser): Promise<boolean> => {
    if (!hasFinanceAccess(user)) return false
    return hasUserPermission(user, pageSlug, action)
  }
}

/** Прямая проверка финансовой роли (для `type: 'custom'`). */
export function requireFinanceRole(user: DbUser): boolean {
  return hasFinanceAccess(user)
}

/** Справочно: список ролей с финансами (для UI/документации). */
export const FINANCE_ROLE_LIST: readonly string[] = FINANCE_ROLES
