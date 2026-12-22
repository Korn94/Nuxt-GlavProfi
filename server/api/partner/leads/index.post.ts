// server/api/partner/leads/index.post.ts
/**
 * 📍 Эндпоинт: POST /api/partner/leads
 *
 * Передача клиента (лида) партнёром из личного кабинета (/cabinet/partner/new-lead).
 *
 * Партнёр определяется по текущему пользователю (partners.userId = user.id):
 * partnerId из тела запроса НЕ принимается — иначе можно было бы писать лиды
 * в чужой кабинет.
 *
 * Проверки:
 *  - профиль партнёра существует и не в архиве;
 *  - телефон клиента — полный РФ-номер и ещё не встречается в базе лидов (409);
 *  - rate limit на кабинет партнёра (20 передач в час).
 *
 * Лид создаётся на этапе «new» с нулевым вознаграждением: сумма договора и
 * вознаграждение по сетке появятся, когда менеджер их проставит.
 * Номер лида (GP-XXXXX) подбирается с защитой от гонки (см. partnerLeads.ts).
 *
 * ⚠️ Доступ — только роль 'partner' (server/middleware/auth.ts, '/api/partner/leads').
 *
 * @body {
 *   clientName: string, clientPhone: string, objectAddress?: string,
 *   objectArea?: number | string | null, description?: string,
 *   clientAwareness?: 'aware' | 'not_warned' | 'hidden'
 * }
 * @returns 201 созданный лид
 */

import { defineEventHandler, readBody, createError, getRequestIP, getRequestHeader, setResponseStatus } from 'h3'
import { z } from 'zod'
import { eq } from 'drizzle-orm'

import { db } from '../../../db'
import { partners, partnerLeads } from '../../../db/schema'
import { isCompleteRuPhone, normalizeRuPhone } from 'shared/utils/phone'
import {
  isPartnerLeadClientAwareness,
  type PartnerLeadClientAwareness
} from 'shared/constants/partners'
import { createPartnerLeadWithNumber, isPartnerLeadPhoneTaken } from '../../../utils/partnerLeads'
import { allowRequest } from '../../../utils/rateLimit'
import { logAuth } from '../../../utils/fileLogger'

// ============================================
// 1. ZOD-ВАЛИДАЦИЯ ТЕЛА ЗАПРОСА
// ============================================

const CreateLeadBodySchema = z.object({
  clientName: z.string().min(1, 'Укажите имя клиента').max(255, 'Имя клиента слишком длинное'),
  clientPhone: z.string().min(1, 'Укажите телефон клиента').max(50),
  objectAddress: z.string().max(500, 'Адрес слишком длинный').nullish(),
  objectArea: z.union([z.number(), z.string(), z.null()]).optional(),
  description: z.string().max(2000, 'Описание слишком длинное').nullish(),
  clientAwareness: z.string().max(20).optional()
})

// Лимит передач клиентов с одного кабинета: 20 в час.
// Партнёр может передать несколько клиентов подряд — это нормально, но не флуд.
const CREATE_LEAD_RATE_LIMIT = 20
const CREATE_LEAD_RATE_WINDOW_MS = 60 * 60 * 1000

// Пометки в описании для менеджера — зависят от того, что партнёр выбрал
// в вопросе «Клиент знает, что вы рекомендуете ГлавПрофи?».
//  - not_warned: клиент пока не в курсе — сначала связаться с партнёром;
//  - hidden: партнёр просит не сообщать клиенту о рекомендации вовсе.
const CLIENT_NOT_WARNED_NOTE = 'Клиент не предупреждён о рекомендации — сначала связаться с партнёром'
const CLIENT_HIDDEN_NOTE = 'Партнёр просит не сообщать клиенту о рекомендации — не упоминать, что контакт передан партнёром'

// ============================================
// 2. ОБРАБОТЧИК
// ============================================

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  // ── Rate limit по кабинету партнёра ──
  if (!allowRequest(`partner-lead:${user.id}`, CREATE_LEAD_RATE_LIMIT, CREATE_LEAD_RATE_WINDOW_MS)) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Слишком много передач подряд. Попробуйте позже'
    })
  }

  // ── Профиль партнёра по текущему пользователю ──
  const [partner] = await db
    .select()
    .from(partners)
    .where(eq(partners.userId, user.id))

  if (!partner) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Профиль партнёра не найден. Напишите вашему менеджеру'
    })
  }

  if (!partner.isActive) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Кабинет партнёра в архиве — передача клиентов недоступна'
    })
  }

  // ── Чтение и валидация тела ──
  const rawBody = await readBody(event)
  const parseResult = CreateLeadBodySchema.safeParse(rawBody ?? {})

  if (!parseResult.success) {
    const issues = parseResult.error.issues.map((issue) => issue.message).join('; ')
    throw createError({
      statusCode: 400,
      statusMessage: `Ошибка валидации: ${issues}`
    })
  }

  const body = parseResult.data

  const clientName = body.clientName.trim()
  if (!clientName) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите имя клиента' })
  }

  // ── Телефон клиента: полный РФ-номер + защита от повторной передачи ──
  if (!isCompleteRuPhone(body.clientPhone)) {
    throw createError({ statusCode: 400, statusMessage: 'Введите корректный номер телефона клиента' })
  }
  const clientPhone = normalizeRuPhone(body.clientPhone)

  if (await isPartnerLeadPhoneTaken(clientPhone)) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Этот номер уже есть в базе. Повторная передача невозможна'
    })
  }

  // ── Площадь объекта (м²) ──
  let objectArea: string | null = null
  if (body.objectArea !== undefined && body.objectArea !== null && body.objectArea !== '') {
    const area = Number(String(body.objectArea).replace(',', '.'))
    if (!Number.isFinite(area) || area <= 0 || area > 1_000_000) {
      throw createError({ statusCode: 400, statusMessage: 'Укажите корректную площадь объекта в м²' })
    }
    objectArea = String(area)
  }

  const objectAddress = (body.objectAddress ?? '').trim() || null

  // ── Осведомлённость клиента о рекомендации (по умолчанию — знает) ──
  let clientAwareness: PartnerLeadClientAwareness = 'aware'
  if (body.clientAwareness !== undefined && body.clientAwareness !== '') {
    if (!isPartnerLeadClientAwareness(body.clientAwareness)) {
      throw createError({ statusCode: 400, statusMessage: 'Неизвестный вариант осведомлённости клиента' })
    }
    clientAwareness = body.clientAwareness
  }

  // ── Описание: задача клиента + пометка для менеджера по осведомлённости ──
  const descriptionParts: string[] = []
  const descriptionText = (body.description ?? '').trim()
  if (descriptionText) descriptionParts.push(descriptionText)
  if (clientAwareness === 'not_warned') descriptionParts.push(CLIENT_NOT_WARNED_NOTE)
  else if (clientAwareness === 'hidden') descriptionParts.push(CLIENT_HIDDEN_NOTE)
  const description = descriptionParts.join('\n\n') || null

  // ── Создание лида: статус «new», вознаграждение посчитает менеджер ──
  const leadNumber = await createPartnerLeadWithNumber({
    partnerId: partner.id,
    clientName,
    clientPhone,
    objectAddress,
    objectArea,
    description,
    status: 'new',
    contractAmount: null,
    rewardAmount: '0.00'
  })

  const [created] = await db
    .select()
    .from(partnerLeads)
    .where(eq(partnerLeads.leadNumber, leadNumber))

  // 📓 Аудит: партнёр передал клиента. Телефон и описание в лог не пишем.
  await logAuth('partner-lead-created', {
    userId: user.id,
    partnerId: partner.id,
    leadNumber,
    ip: getRequestIP(event, { xForwardedFor: true }),
    userAgent: (getRequestHeader(event, 'user-agent') || '').slice(0, 200)
  })

  setResponseStatus(event, 201)

  return created
})
