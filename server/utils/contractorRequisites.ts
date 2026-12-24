// server/utils/contractorRequisites.ts
/**
 * 🧾 Реквизиты подрядчика (юрлицо/ИП) — чистые хелперы без обращения к БД.
 *
 * Используются:
 * - `server/services/contractors/repository.ts` — отбор/нормализация полей при create/update;
 * - `server/services/contractors/service.ts` — валидация перед записью (ошибка → 400);
 * - тесты (`tests/contractor-requisites.test.ts`).
 */
import {
  SUBCONTRACTOR_REQUISITE_FIELDS,
  type SubcontractorLegalForm
} from '~/types/contractors'

const LEGAL_FORMS: SubcontractorLegalForm[] = ['ooo', 'ip', 'self_employed', 'individual', 'other']

/** Максимальные длины строковых реквизитов (по размерам колонок в БД) */
const MAX_LENGTHS: Array<{ field: string; label: string; max: number }> = [
  { field: 'fullName', label: 'Полное наименование', max: 1000 },
  { field: 'legalAddress', label: 'Юридический адрес', max: 2000 },
  { field: 'signatoryPost', label: 'Должность подписанта', max: 255 },
  { field: 'signatoryName', label: 'ФИО подписанта', max: 255 },
  { field: 'bankName', label: 'Банк', max: 255 }
]

/** Текстовые поля с проверкой «только цифры» и допустимой длиной */
const DIGIT_RULES: Array<{ field: string; label: string; lengths: number[] }> = [
  { field: 'inn', label: 'ИНН', lengths: [10, 12] },
  { field: 'kpp', label: 'КПП', lengths: [9] },
  { field: 'ogrn', label: 'ОГРН', lengths: [13, 15] },
  { field: 'bankBik', label: 'БИК', lengths: [9] },
  { field: 'bankAccount', label: 'Расчётный счёт', lengths: [20] },
  { field: 'bankCorrAccount', label: 'Корр. счёт', lengths: [20] }
]

/** Строка → trim → пустая строка превращается в null */
export function normalizeOptionalString(value: unknown): string | null {
  if (value === undefined || value === null) return null
  const str = String(value).trim()
  return str.length > 0 ? str : null
}

/** Только цифры и допустимая длина (для ИНН/КПП/ОГРН/БИК/счетов) */
function checkDigits(value: string | null, lengths: number[]): boolean {
  if (!value) return true
  return /^\d+$/.test(value) && lengths.includes(value.length)
}

/**
 * Отбирает из input только переданные поля реквизитов подрядчика.
 * `undefined` (поле не передано) — пропускаем; пустая строка → null (очистка поля).
 */
export function pickSubcontractorRequisites(
  input: Record<string, any> | null | undefined
): Record<string, any> {
  const result: Record<string, any> = {}
  if (!input || typeof input !== 'object') return result

  for (const field of SUBCONTRACTOR_REQUISITE_FIELDS) {
    if (input[field] === undefined) continue

    if (field === 'legalForm') {
      const raw = normalizeOptionalString(input[field])
      result[field] = raw && (LEGAL_FORMS as string[]).includes(raw) ? raw : null
      continue
    }

    result[field] = normalizeOptionalString(input[field])
  }

  return result
}

/**
 * Проверка реквизитов подрядчика (и e-mail) перед записью в БД.
 * Возвращает текст первой ошибки или null, если всё корректно.
 * Пустые/непереданные поля допустимы — реквизиты необязательны.
 */
export function validateSubcontractorRequisites(
  input: Record<string, any> | null | undefined
): string | null {
  if (!input || typeof input !== 'object') return null

  for (const rule of DIGIT_RULES) {
    const value = normalizeOptionalString(input[rule.field])
    if (!checkDigits(value, rule.lengths)) {
      return `${rule.label} должен состоять из ${rule.lengths.join(' или ')} цифр`
    }
  }

  for (const { field, label, max } of MAX_LENGTHS) {
    const value = normalizeOptionalString(input[field])
    if (value && value.length > max) {
      return `${label}: не более ${max} символов`
    }
  }

  const email = normalizeOptionalString(input.email)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Некорректный e-mail'
  }

  return null
}
