// server/utils/partnerLeads.ts
import { db } from '../db'
import { partnerLeads } from '../db/schema'
import { normalizeRuPhone } from 'shared/utils/phone'

/** Сколько раз пробуем вставить лид, если номер GP-XXXXX заняли параллельным запросом */
const CREATE_LEAD_MAX_ATTEMPTS = 3

/**
 * Генерирует следующий номер лида в формате GP-XXXXX (напр. GP-00152).
 * Номер вычисляется как max существующей числовой части + 1,
 * поэтому переживает удаления записей (unique-ограничение не нарушится).
 */
export async function generateLeadNumber(): Promise<string> {
  const rows = await db.select({ leadNumber: partnerLeads.leadNumber }).from(partnerLeads)

  let max = 0
  for (const row of rows) {
    const match = row.leadNumber.match(/^GP-(\d+)$/)
    if (match) {
      max = Math.max(max, parseInt(match[1] ?? '0', 10))
    }
  }

  return `GP-${String(max + 1).padStart(5, '0')}`
}

/**
 * Занят ли телефон клиента в базе лидов партнёрской программы.
 *
 * Сравниваем нормализованные РФ-номера: в БД номер лежит в том виде, как его
 * ввели (админ мог ввести «8 910 …», партнёр — «+7 (910) …»). Неполный или
 * иностранный номер → false (проверять нечего).
 *
 * Используется и в проверке номера (POST /api/partner/check-phone),
 * и при передаче клиента (POST /api/partner/leads) — защита от дублей.
 */
export async function isPartnerLeadPhoneTaken(phone: unknown): Promise<boolean> {
  const normalized = normalizeRuPhone(phone)
  if (!normalized) return false

  const rows = await db
    .select({ clientPhone: partnerLeads.clientPhone })
    .from(partnerLeads)

  return rows.some((row) => normalizeRuPhone(row.clientPhone) === normalized)
}

type NewPartnerLead = Omit<typeof partnerLeads.$inferInsert, 'leadNumber'>

/**
 * Вставляет лид, подбирая свободный номер GP-XXXXX.
 *
 * Между чтением max и вставкой возможна гонка двух одновременных запросов:
 * уникальный индекс по lead_number вернёт ER_DUP_ENTRY — тогда подбираем
 * номер заново (до CREATE_LEAD_MAX_ATTEMPTS попыток).
 *
 * @returns присвоенный номер лида
 */
export async function createPartnerLeadWithNumber(values: NewPartnerLead): Promise<string> {
  for (let attempt = 1; attempt <= CREATE_LEAD_MAX_ATTEMPTS; attempt += 1) {
    const leadNumber = await generateLeadNumber()

    try {
      await db.insert(partnerLeads).values({ ...values, leadNumber })
      return leadNumber
    } catch (error: any) {
      const code = error?.code || error?.cause?.code
      if (code !== 'ER_DUP_ENTRY' || attempt === CREATE_LEAD_MAX_ATTEMPTS) throw error
    }
  }

  throw new Error('Не удалось подобрать свободный номер лида')
}