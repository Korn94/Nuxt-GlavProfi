// server/api/partner/register.post.ts
/**
 * 📍 Эндпоинт: POST /api/partner/register
 *
 * Самостоятельная регистрация партнёра с публичной страницы (/partner и др.).
 * Создаёт пользователя с ролью 'partner' и связанный профиль партнёра:
 *   users   { login, password (bcrypt), name = логин, phone (7XXXXXXXXXX), role: 'partner' }
 *   partners{ userId, type, phone, contactPerson, isActive: true }
 *
 * Вход после регистрации — POST /api/auth/login: подходит и логин, и телефон.
 *
 * ⚠️ Публичный эндпоинт (в PUBLIC_PATHS мидлвара server/middleware/auth.ts).
 *    Защита от флуда — rate limit по IP (10 попыток в час).
 *
 * @body { login: string, password: string, phone: string, name?: string, partnerType?: 'realtor' | 'designer' }
 * @returns 201 { id, login, phone, name, type, role }
 */

import { defineEventHandler, readBody, createError, getRequestIP, getRequestHeader, setResponseStatus } from 'h3'
import { z } from 'zod'
import bcryptjs from 'bcryptjs'
import { eq } from 'drizzle-orm'

import { db } from '../../db'
import { users, partners } from '../../db/schema'
import { isCompleteRuPhone, normalizeRuPhone } from 'shared/utils/phone'
import { isPartnerType, type PartnerType } from 'shared/constants/partners'
import {
  describePartnerLoginProblem,
  PARTNER_PASSWORD_MAX_LENGTH,
  PARTNER_PASSWORD_MIN_LENGTH
} from 'shared/utils/authIdentifier'
import { allowRequest } from '../../utils/rateLimit'
import { logAuth } from '../../utils/fileLogger'

// ============================================
// 1. ZOD-ВАЛИДАЦИЯ ТЕЛА ЗАПРОСА
// ============================================

const RegisterBodySchema = z.object({
  login: z.string().min(1, 'Логин обязателен').max(100),
  password: z.string().min(1, 'Пароль обязателен').max(255),
  phone: z.string().min(1, 'Телефон обязателен').max(50),
  name: z.string().max(255).optional(),
  partnerType: z.string().max(30).optional()
})

// Лимит попыток регистрации с одного IP: 10 в час
// (агентство может регистрировать несколько брокеров с одного офисного IP)
const REGISTER_RATE_LIMIT = 10
const REGISTER_RATE_WINDOW_MS = 60 * 60 * 1000

// ============================================
// 2. ОБРАБОТЧИК
// ============================================

export default defineEventHandler(async (event) => {
  const ipAddress = getRequestIP(event, { xForwardedFor: true })
  const userAgent = getRequestHeader(event, 'user-agent') || undefined

  // ── Rate limit по IP ──
  if (!allowRequest(`partner-register:${ipAddress || 'unknown'}`, REGISTER_RATE_LIMIT, REGISTER_RATE_WINDOW_MS)) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Слишком много попыток регистрации. Попробуйте позже'
    })
  }

  // ── Чтение и валидация тела ──
  const rawBody = await readBody(event)
  const parseResult = RegisterBodySchema.safeParse(rawBody)

  if (!parseResult.success) {
    const issues = parseResult.error.issues
      .map(i => `${i.path.join('.')}: ${i.message}`)
      .join('; ')
    throw createError({ statusCode: 400, statusMessage: `Ошибка валидации: ${issues}` })
  }

  const body = parseResult.data
  const login = body.login.trim()
  const password = body.password

  // ── Логин ──
  const loginProblem = describePartnerLoginProblem(login)
  if (loginProblem) {
    throw createError({ statusCode: 400, statusMessage: loginProblem })
  }

  // ── Пароль ──
  if (password.length < PARTNER_PASSWORD_MIN_LENGTH) {
    throw createError({
      statusCode: 400,
      statusMessage: `Пароль должен содержать минимум ${PARTNER_PASSWORD_MIN_LENGTH} символов`
    })
  }
  if (password.length > PARTNER_PASSWORD_MAX_LENGTH) {
    throw createError({
      statusCode: 400,
      statusMessage: `Пароль должен содержать не более ${PARTNER_PASSWORD_MAX_LENGTH} символов`
    })
  }

  // ── Телефон: обязателен, только полный РФ-номер ──
  if (!isCompleteRuPhone(body.phone)) {
    throw createError({ statusCode: 400, statusMessage: 'Введите корректный номер телефона' })
  }
  const phone = normalizeRuPhone(body.phone)

  // ── Тип партнёра: по умолчанию риелтор (страница /partner) ──
  let partnerType: PartnerType = 'realtor'
  if (body.partnerType !== undefined && body.partnerType !== '') {
    if (!isPartnerType(body.partnerType)) {
      throw createError({ statusCode: 400, statusMessage: 'Неизвестный тип партнёра' })
    }
    partnerType = body.partnerType
  }

  // ── Проверка занятости логина и телефона ──
  const [byLogin] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.login, login))

  if (byLogin) {
    throw createError({ statusCode: 409, statusMessage: 'Пользователь с таким логином уже существует' })
  }

  const [byPhone] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.phone, phone))

  if (byPhone) {
    throw createError({ statusCode: 409, statusMessage: 'Пользователь с таким номером телефона уже зарегистрирован' })
  }

  // ── Создание пользователя + профиля партнёра одной транзакцией ──
  const hashedPassword = await bcryptjs.hash(password, 10)
  const displayName = body.name?.trim() || login

  let newUserId: number
  try {
    newUserId = await db.transaction(async (tx) => {
      const [createdUser] = await tx
        .insert(users)
        .values({
          login,
          password: hashedPassword,
          name: displayName,
          phone,
          role: 'partner'
        })
        .$returningId()

      if (!createdUser?.id) {
        throw createError({ statusCode: 500, statusMessage: 'Не удалось создать пользователя' })
      }

      await tx.insert(partners).values({
        userId: createdUser.id,
        type: partnerType,
        phone,
        contactPerson: displayName,
        isActive: true
      })

      return createdUser.id
    })
  } catch (error: any) {
    // Гонка двух одновременных регистраций на один логин/телефон
    const code = error?.code || error?.cause?.code
    if (code === 'ER_DUP_ENTRY') {
      throw createError({ statusCode: 409, statusMessage: 'Логин или телефон уже заняты' })
    }
    throw error
  }

  // 📓 Аудит (logs/auth.log): самостоятельная регистрация партнёра. Пароль не пишем никогда.
  await logAuth('partner-registered', {
    userId: newUserId,
    login,
    phone,
    partnerType,
    ip: ipAddress,
    userAgent: (userAgent || '').slice(0, 200)
  })

  setResponseStatus(event, 201)

  return {
    id: newUserId,
    login,
    phone,
    name: displayName,
    type: partnerType,
    role: 'partner'
  }
})
