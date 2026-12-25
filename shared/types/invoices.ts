// shared/types/invoices.ts
/**
 * 🧾 Типы модуля «Счета на оплату» (используются сервером и клиентом).
 */

export const INVOICE_STATUSES = ['draft', 'issued', 'sent', 'paid', 'cancelled'] as const
export type InvoiceStatus = typeof INVOICE_STATUSES[number]

export const INVOICE_PURPOSE_KINDS = ['advance', 'intermediate', 'final', 'other'] as const
export type InvoicePurposeKind = typeof INVOICE_PURPOSE_KINDS[number]

export function isValidInvoiceStatus(value: unknown): value is InvoiceStatus {
  return typeof value === 'string' && (INVOICE_STATUSES as readonly string[]).includes(value)
}

export function isValidPurposeKind(value: unknown): value is InvoicePurposeKind {
  return typeof value === 'string' && (INVOICE_PURPOSE_KINDS as readonly string[]).includes(value)
}

/** Позиция счёта в запросе (без id) */
export interface InvoiceItemInput {
  name: string
  unit?: string | null
  quantity?: number | string | null
  unitPrice?: number | string | null
  /** Заголовок раздела: строка-подпись, не участвует в суммах и нумерации */
  isHeading?: boolean | null
}

/** Позиция счёта (DTO) */
export interface InvoiceItemDTO {
  id: number
  order: number
  name: string
  unit: string
  quantity: number
  unitPrice: number
  amount: number
  /** Заголовок раздела (не участвует в итогах и нумерации печатной формы) */
  isHeading: boolean
}

/** Полный счёт (DTO) */
export interface InvoiceDTO {
  id: number
  number: string
  /** Дата счёта, формат YYYY-MM-DD */
  invoiceDate: string
  status: InvoiceStatus
  statusDate: string | null
  paidAt: string | null

  // Поставщик (снимок реквизитов)
  sellerKey: string
  sellerName: string
  sellerFullName: string
  sellerInn: string
  sellerKpp: string | null
  sellerOgrn: string | null
  sellerOgrnLabel: 'ОГРН' | 'ОГРНИП'
  sellerAddress: string
  sellerSignaturePost: string
  sellerSignatory: string

  // Банк поставщика (снимок)
  bankKey: string
  bankName: string
  bankBik: string
  bankAccount: string
  bankCorrAccount: string
  /** Показывать корр. счёт в печатной форме (нужен редко, по умолчанию скрыт) */
  showCorrAccount: boolean

  // Покупатель
  buyerName: string
  buyerFullName: string | null
  buyerInn: string | null
  buyerKpp: string | null
  buyerOgrn: string | null
  buyerType: string | null
  buyerAddress: string | null
  /** Статус из DaData на момент подбора (ACTIVE, LIQUIDATED, …) */
  buyerStatus: string | null

  // Суммы
  subtotal: number
  vatEnabled: boolean
  vatRate: number
  vatAmount: number
  total: number

  // Назначение платежа
  purposeKind: InvoicePurposeKind
  paymentPurpose: string | null
  contractNumber: string | null
  /** Дата договора, формат YYYY-MM-DD */
  contractDate: string | null
  comment: string | null

  // Связь с объектом
  objectId: number | null
  /** ID строки синхронизации в object_invoices (если есть) */
  objectInvoiceId: number | null
  syncWithObject: boolean

  createdBy: number | null
  createdAt: string
  updatedAt: string
  items: InvoiceItemDTO[]
}

/** Строка списка счетов */
export interface InvoiceListItemDTO {
  id: number
  number: string
  invoiceDate: string
  status: InvoiceStatus
  buyerName: string
  buyerInn: string | null
  sellerKey: string
  total: number
  objectId: number | null
  syncWithObject: boolean
  paidAt: string | null
  createdAt: string
}

/** Тело запроса на создание/обновление счёта */
export interface InvoiceInput {
  /** Если не передан при создании — сгенерируется автоматически (ДДММГГ/N) */
  number?: string | null
  invoiceDate?: string | null
  sellerKey?: string | null
  bankKey?: string | null
  /** Переопределение расчётного счёта (например, если в справочнике он не заполнен) */
  bankAccount?: string | null
  /** Показывать корр. счёт в печатной форме (редкий случай) */
  showCorrAccount?: boolean | null
  status?: InvoiceStatus | null

  buyerName?: string | null
  buyerFullName?: string | null
  buyerInn?: string | null
  buyerKpp?: string | null
  buyerOgrn?: string | null
  buyerType?: string | null
  buyerAddress?: string | null
  buyerStatus?: string | null

  vatEnabled?: boolean | null
  vatRate?: number | string | null

  purposeKind?: InvoicePurposeKind | null
  paymentPurpose?: string | null
  contractNumber?: string | null
  contractDate?: string | null
  comment?: string | null

  objectId?: number | null
  syncWithObject?: boolean | null

  items?: InvoiceItemInput[]
}

/**
 * Предзаполнение счёта по объекту: GET /api/invoices/prefill?objectId=…
 * Возвращает только то, что есть в объекте/организации; реквизиты покупателя
 * (название, КПП, ОГРН, адрес) подтягиваются из DaData по ИНН организации.
 */
export interface InvoiceObjectPrefill {
  object: {
    id: number
    name: string
    address: string | null
    status: string
  }
  buyer: {
    inn: string | null
  }
  contract: {
    number: string | null
    /** Дата договора, формат YYYY-MM-DD */
    date: string | null
    type: string | null
    status: string | null
  } | null
}

/** Реквизиты покупателя, полученные из DaData */
export interface DadataBuyerRequisites {
  name: string
  fullName: string
  inn: string
  kpp: string | null
  ogrn: string | null
  type: string | null
  status: string
  address: string | null
  managementName: string | null
  managementPost: string | null
}
