// shared/utils/invoiceFormat.ts
/**
 * 🧾 Форматирование и подписи для модуля счетов (клиент + сервер).
 */
import type { InvoiceStatus, InvoicePurposeKind } from 'shared/types/invoices'

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Черновик',
  issued: 'Выставлен',
  sent: 'Отправлен',
  paid: 'Оплачен',
  cancelled: 'Отменён',
}

export const PURPOSE_KIND_LABELS: Record<InvoicePurposeKind, string> = {
  advance: 'Авансовый',
  intermediate: 'Промежуточный',
  final: 'Закрывающий',
  other: 'Другое',
}

/** Подпись для итоговой печатной формы по статусу */
export const INVOICE_STATUS_HINTS: Record<InvoiceStatus, string> = {
  draft: 'Черновик — ещё не выставлен клиенту',
  issued: 'Счёт выставлен',
  sent: 'Счёт отправлен клиенту',
  paid: 'Счёт оплачен',
  cancelled: 'Счёт отменён',
}

/** Сумма с разделителями разрядов и 2 знаками: 12 345,67 */
export function formatAmount(value: number | string | null | undefined): string {
  const num = Number(value) || 0
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
}

/** Сумма с рублём: 12 345,67 ₽ */
export function formatInvoiceMoney(value: number | string | null | undefined): string {
  return `${formatAmount(value)} ₽`
}

/** '2026-12-16' или ISO → '16.12.2026' */
export function formatDateRu(value: string | null | undefined): string {
  if (!value) return ''
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return String(value)
  return `${match[3]}.${match[2]}.${match[1]}`
}

/** Сегодняшняя дата в формате YYYY-MM-DD (локально, без TZ-сдвигов) */
export function todayIsoDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 'YYYY-MM-DD' → 'ДДММГГ' (префикс номера счёта: 2026-12-16 → 161226) */
export function invoiceNumberPrefix(invoiceDate: string | null | undefined): string {
  const match = String(invoiceDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return ''
  const [, year, month, day] = match
  if (!year || !month || !day) return ''
  return `${day}${month}${year.slice(2)}`
}

/**
 * Шаблон назначения платежа.
 *
 * Пример:
 *   advance + contract 161226-1 от 2026-12-16
 *   → «Авансовый платёж за отделочные работы по договору № 161226-1 от 16.12.2026»
 */
export function buildPaymentPurposeTemplate(params: {
  purposeKind: InvoicePurposeKind
  number?: string | null
  invoiceDate?: string | null
  contractNumber?: string | null
  contractDate?: string | null
}): string {
  const { purposeKind, number, invoiceDate, contractNumber, contractDate } = params
  const dateText = formatDateRu(invoiceDate)

  if (purposeKind === 'other') {
    if (number) {
      return `Оплата по счёту № ${number}${dateText ? ` от ${dateText}` : ''}`
    }
    return 'Оплата по счёту'
  }

  const kindPrefix: Record<Exclude<InvoicePurposeKind, 'other'>, string> = {
    advance: 'Авансовый платёж',
    intermediate: 'Промежуточный платёж',
    final: 'Окончательный расчёт',
  }

  const base = `${kindPrefix[purposeKind]} за отделочные работы`
  const contractNo = (contractNumber || '').trim()
  const contractDateText = formatDateRu(contractDate)

  if (contractNo) {
    return `${base} по договору № ${contractNo}${contractDateText ? ` от ${contractDateText}` : ''}`
  }

  if (number) {
    return `${base} (счёт № ${number}${dateText ? ` от ${dateText}` : ''})`
  }

  return base
}

/** Срок действия счёта (банковских дней с даты выставления) */
export const INVOICE_VALID_DAYS = 5

/** Склонение «банковский день» в родительном падеже (после «в течение») */
function bankDaysGenitive(days: number): string {
  const mod100 = days % 100
  const mod10 = days % 10
  if (mod100 >= 11 && mod100 <= 19) return 'банковских дней'
  if (mod10 === 1) return 'банковского дня'
  return 'банковских дней'
}

/** Текст о сроке действия счёта для печатной формы */
export function invoiceValidityText(days: number = INVOICE_VALID_DAYS): string {
  return `Счёт действителен к оплате в течение ${days} ${bankDaysGenitive(days)} с даты выставления.`
}

/**
 * Статусы контрагента из DaData (поле buyerStatus) — человекочитаемые подписи.
 * Используются в редакторе счёта и в предупреждениях печатной формы.
 */
export const BUYER_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'действующая',
  LIQUIDATING: 'в процессе ликвидации',
  LIQUIDATED: 'ликвидирована',
  BANKRUPT: 'банкрот',
  REORGANIZING: 'в процессе реорганизации',
  UNKNOWN: 'неизвестен',
}
