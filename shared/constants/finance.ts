// shared/constants/finance.ts
/**
 * 💰 Финансовый контур (единый источник истины)
 *
 * Зачем отдельно от матрицы прав страниц:
 * - Постраничные права (`objects.view`, `materials.view`, ...) отвечают за
 *   НАВИГАЦИЮ и ДЕЙСТВИЯ, но не должны открывать деньги.
 * - Доступ к финансам компании — отдельная ось, заданная ЯВНО списком ролей.
 *   Ошибочно выданное право на страницу (например, `objects.view` мастеру)
 *   не открывает ни смету, ни баланс, ни суммы операций.
 * - Правило fail-closed: неизвестная роль / отсутствие данных → финансов нет.
 *
 * Исключение по продукту: страница «Подневка» (`daily-work`) — прораб видит
 * ставки и суммы подёнки, поэтому эндпоинты `/api/works/daily-work/*`
 * финансовым контуром НЕ закрываются (см. server/middleware/auth.ts).
 *
 * Импорт:
 *   import { FINANCE_ROLES, isFinanceRole } from 'shared/constants/finance'
 */

/**
 * Роли, которым доступны финансы компании целиком
 * (объекты, сметы, операции, балансы, счета, акты, договорённости).
 *
 * ⚠️ Матрица прав страниц на это НЕ влияет — только этот список.
 */
export const FINANCE_ROLES = ['admin', 'manager'] as const

export type FinanceRole = (typeof FINANCE_ROLES)[number]

/**
 * Является ли роль «финансовой» (видит финансы компании).
 * Fail-closed: пустое/неизвестное значение → false.
 */
export function isFinanceRole(role: string | null | undefined): boolean {
  if (!role) return false
  return (FINANCE_ROLES as readonly string[]).includes(role)
}

// ============================================
// 📋 ФИНАНСОВЫЕ ПОЛЯ (для санитайзера ответов)
// ============================================

/**
 * Денежные колонки таблицы `objects` (server/db/schema.ts).
 * Они попадают в ответы через `...object`, поэтому вырезаются отдельно.
 */
export const OBJECT_FINANCE_COLUMNS = [
  'totalIncome',
  'totalWorks',
  'profit',
  'totalBalance'
] as const

/**
 * Финансовые поля/блоки ответов эндпоинтов объектов
 * (`/api/objects`, `/api/objects/[id]/full`, `/api/objects/[id]/group`, ...).
 */
export const OBJECT_FINANCE_FIELDS = [
  ...OBJECT_FINANCE_COLUMNS,
  'expenses',
  'materialIncoming',
  'materialOutgoing',
  'materialBalance',
  'contractAmount',
  'invoiceStats',
  'actStats',
  'finance',
  'finances',
  'budget',
  'budgets',
  'invoices',
  'acts',
  'contract',
  'contracts',
  'totals',
  'groupObjects',
  'documentsByObject',
  // Счётчик договоров субподряда — часть финансового блока «Подрядчики»
  'subcontractAgreementsCount'
] as const

/** Денежные поля записей материалов (чеки). */
export const MATERIAL_FINANCE_FIELDS = ['amount'] as const

/** Денежные поля работ (сумма мастеру/рабочему). */
export const WORK_FINANCE_FIELDS = ['workerAmount'] as const

/** Денежные поля контрагентов (баланс и подневная ставка). */
export const CONTRACTOR_FINANCE_FIELDS = ['balance', 'dailyRate'] as const

/**
 * Флаг, который сервер добавляет в «смешанные» ответы, когда финансовые
 * поля вырезаны. Клиент ориентируется на него (а не на роль) при отрисовке.
 */
export const FINANCE_HIDDEN_FLAG = 'financeHidden'
