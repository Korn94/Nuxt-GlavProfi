// shared/utils/subcontractAgreement.ts
/**
 * Договор субподряда на объекте: статусы, нормализация и валидация payload.
 *
 * Используется:
 * - сервер: POST/PUT `/api/objects/.../subcontract-agreements*`
 * - клиент: форма договора субподряда (подписи статусов, разбор дат)
 *
 * Правило продукта: обязателен ТОЛЬКО подрядчик (`subcontractorId`), остальные
 * поля (номер, дата, сумма, предмет, статус, комментарий) необязательны — их
 * можно заполнить позже.
 */
import { toDbDateTime, toMskDayKey } from './objectDates'

/** Допустимые статусы договора субподряда (совпадают с enum в БД). */
export const SUBCONTRACT_AGREEMENT_STATUSES = ['draft', 'active', 'completed', 'cancelled'] as const

export type SubcontractAgreementStatus = (typeof SUBCONTRACT_AGREEMENT_STATUSES)[number]

/** Человекочитаемые подписи статусов для UI. */
export const SUBCONTRACT_AGREEMENT_STATUS_LABELS: Record<SubcontractAgreementStatus, string> = {
  draft: 'Черновик',
  active: 'Действует',
  completed: 'Завершён',
  cancelled: 'Расторгнут'
}

/** Нормализованный набор полей (только те, что реально пришли во входных данных). */
export interface SubcontractAgreementPatch {
  subcontractorId?: number
  number?: string | null
  /** MySQL DATETIME: 'YYYY-MM-DD 00:00:00' (МСК-полночь) либо null */
  agreementDate?: string | null
  subject?: string | null
  /** Денежная строка с 2 знаками: '12500.00' */
  amount?: string
  status?: SubcontractAgreementStatus
  comment?: string | null
}

export type SubcontractAgreementNormalizeResult =
  | { ok: true; value: SubcontractAgreementPatch }
  | { ok: false; error: string }

const MAX_NUMBER_LENGTH = 100
const MAX_SUBJECT_LENGTH = 5000
const MAX_COMMENT_LENGTH = 5000

function isProvided(source: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined
}

function normalizeText(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text ? text : null
}

function normalizePositiveId(value: unknown): number | null {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

/** Сумма → '0.00'-строка; пусто = 0; отрицательное/нечисловое → null (ошибка). */
function normalizeAmount(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return '0.00'
  const amount = Number(String(value).replace(',', '.'))
  if (!Number.isFinite(amount) || amount < 0) return null
  return (Math.round(amount * 100) / 100).toFixed(2)
}

/**
 * Нормализует и валидирует тело запроса договора субподряда.
 *
 * - `requireSubcontractor: true` — для создания: подрядчик обязателен;
 * - для обновления — в результат попадают только пришедшие поля (PATCH-семантика).
 */
export function normalizeSubcontractAgreementInput(
  input: Record<string, unknown> | null | undefined,
  options: { requireSubcontractor?: boolean } = {}
): SubcontractAgreementNormalizeResult {
  const source: Record<string, unknown> = input && typeof input === 'object'
    ? input
    : {}
  const value: SubcontractAgreementPatch = {}

  if (isProvided(source, 'subcontractorId') || options.requireSubcontractor) {
    const subcontractorId = normalizePositiveId(source.subcontractorId)
    if (!subcontractorId) {
      return { ok: false, error: 'Выберите подрядчика' }
    }
    value.subcontractorId = subcontractorId
  }

  if (isProvided(source, 'number')) {
    const number = normalizeText(source.number)
    if (number && number.length > MAX_NUMBER_LENGTH) {
      return { ok: false, error: `Номер договора длиннее ${MAX_NUMBER_LENGTH} символов` }
    }
    value.number = number
  }

  if (isProvided(source, 'agreementDate')) {
    const raw = source.agreementDate
    if (raw === null || raw === '') {
      value.agreementDate = null
    } else {
      // Календарный день по МСК (см. shared/utils/objectDates):
      // '2026-12-24' и ISO из <input type="date"> дают один и тот же день.
      const dayKey = toMskDayKey(raw)
      if (!dayKey) return { ok: false, error: 'Некорректная дата договора' }
      value.agreementDate = toDbDateTime(dayKey)
    }
  }

  if (isProvided(source, 'subject')) {
    const subject = normalizeText(source.subject)
    if (subject && subject.length > MAX_SUBJECT_LENGTH) {
      return { ok: false, error: `Предмет договора длиннее ${MAX_SUBJECT_LENGTH} символов` }
    }
    value.subject = subject
  }

  if (isProvided(source, 'amount')) {
    const amount = normalizeAmount(source.amount)
    if (amount === null) return { ok: false, error: 'Некорректная сумма договора' }
    value.amount = amount
  }

  if (isProvided(source, 'status')) {
    const raw = source.status
    // Пустое значение — «не менять» (при создании сработает дефолт БД 'draft').
    if (raw !== null && raw !== '') {
      const status = String(raw) as SubcontractAgreementStatus
      if (!SUBCONTRACT_AGREEMENT_STATUSES.includes(status)) {
        return { ok: false, error: 'Некорректный статус договора' }
      }
      value.status = status
    }
  }

  if (isProvided(source, 'comment')) {
    const comment = normalizeText(source.comment)
    if (comment && comment.length > MAX_COMMENT_LENGTH) {
      return { ok: false, error: `Комментарий длиннее ${MAX_COMMENT_LENGTH} символов` }
    }
    value.comment = comment
  }

  return { ok: true, value }
}
