// app/types/contractors.ts
/**
 * Унифицированные типы для работы с контрагентами
 */

export type ContractorType = 'master' | 'worker' | 'foreman' | 'office' | 'subcontractor'

export const CONTRACTOR_TYPES: ContractorType[] = ['master', 'worker', 'foreman', 'office', 'subcontractor']

// ── Реквизиты подрядчика (юрлицо/ИП) ───────────────────────────────────
export type SubcontractorLegalForm = 'ooo' | 'ip' | 'self_employed' | 'individual' | 'other'

export const SUBCONTRACTOR_LEGAL_FORMS: Array<{ value: SubcontractorLegalForm; label: string }> = [
  { value: 'ooo', label: 'ООО' },
  { value: 'ip', label: 'ИП' },
  { value: 'self_employed', label: 'Самозанятый' },
  { value: 'individual', label: 'Физлицо' },
  { value: 'other', label: 'Прочее' }
]

export const SUBCONTRACTOR_LEGAL_FORM_LABELS: Record<SubcontractorLegalForm, string> = {
  ooo: 'ООО',
  ip: 'ИП',
  self_employed: 'Самозанятый',
  individual: 'Физлицо',
  other: 'Прочее'
}

/**
 * Реквизиты подрядчика для внешней бухгалтерии.
 * Заполняются только у контрагента типа `subcontractor`, у остальных типов — undefined.
 */
export interface SubcontractorRequisites {
  legalForm?: SubcontractorLegalForm | null
  fullName?: string | null // Полное наименование
  inn?: string | null // ИНН (10/12 цифр)
  kpp?: string | null // КПП
  ogrn?: string | null // ОГРН/ОГРНИП
  legalAddress?: string | null // Юридический адрес
  signatoryPost?: string | null // Должность подписанта
  signatoryName?: string | null // ФИО подписанта
  bankName?: string | null // Наименование банка
  bankBik?: string | null // БИК
  bankAccount?: string | null // Расчётный счёт
  bankCorrAccount?: string | null // Корр. счёт
}

/** Поля реквизитов подрядчика (единый список для репозитория и UI) */
export const SUBCONTRACTOR_REQUISITE_FIELDS = [
  'legalForm',
  'fullName',
  'inn',
  'kpp',
  'ogrn',
  'legalAddress',
  'signatoryPost',
  'signatoryName',
  'bankName',
  'bankBik',
  'bankAccount',
  'bankCorrAccount'
] as const

// Данные из БД (raw)
export interface ContractorModel extends SubcontractorRequisites {
  id: number
  name: string
  phone: string | null
  email?: string | null // E-mail (только у подрядчика)
  comment: string | null
  balance: string | number
  userId: number | null
  dailyRate?: string | number // ₽/день (masters/workers/subcontractors); 0 = скрыт из подневки
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

// Контрагент + тип
export interface Contractor extends ContractorModel {
  type: ContractorType
}

// DTO для API (JSON)
export interface ContractorDTO extends SubcontractorRequisites {
  id: number
  type: ContractorType
  name: string
  phone: string | null
  email?: string | null // E-mail (только у подрядчика)
  comment: string | null
  balance: string
  userId: number | null
  dailyRate?: string // ₽/день (masters/workers/subcontractors); 0 = скрыт из подневки
  isActive: boolean
  createdAt: string
  updatedAt: string
  user?: {
    id: number
    name: string
    login: string
    role: string
  } | null
}

// Input для создания
export interface ContractorCreateInput extends SubcontractorRequisites {
  name: string
  phone?: string | null
  email?: string | null // E-mail (только у подрядчика)
  comment?: string | null
  balance?: string | number
  userId?: number | null
  dailyRate?: string | number // ₽/день (masters/workers/subcontractors)
  isActive?: boolean
}

// Input для обновления
export interface ContractorUpdateInput extends SubcontractorRequisites {
  name?: string
  phone?: string | null
  email?: string | null // E-mail (только у подрядчика)
  comment?: string | null
  balance?: string | number
  userId?: number | null
  dailyRate?: string | number // ₽/день (masters/workers/subcontractors); 0 = скрыть из подневки
  isActive?: boolean
}

// Кастомные ошибки
export class ContractorNotFoundError extends Error {
  constructor(type: ContractorType, id: number) {
    super(`${type} contractor with id ${id} not found`)
    this.name = 'ContractorNotFoundError'
  }
}

export class InvalidContractorTypeError extends Error {
  constructor(type: string) {
    super(`Invalid contractor type: ${type}`)
    this.name = 'InvalidContractorTypeError'
  }
}
