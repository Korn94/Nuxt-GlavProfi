/**
 * 📍 Эндпоинт: POST /api/auth/login
 *
 * Назначение:
 * - Аутентификация пользователя по логину и паролю
 * - Генерация JWT-токена и создание серверной сессии
 * - Возврат данных пользователя + прав для инициализации клиента
 *
 * ⚠️ Публичный эндпоинт (в PUBLIC_PATHS мидлвара).
 * Он НЕ требует авторизации — он её СОЗДАЁТ.
 *
 * @body { login: string, password: string }
 * @returns { token, user, sessionId, permissions }
 *
 * Улучшения относительно старой версии:
 * - ✅ permissions в одном ответе (нет race condition на клиенте)
 * - ✅ zod-валидация входящего тела
 * - ✅ типобезопасный User через schema inference
 */

import { eventHandler, readBody, createError, getRequestHeader, getRequestIP, getCookie } from 'h3'
import { z } from 'zod'

import { db } from '../../db'
import { users } from '../../db/schema'
import { eq } from 'drizzle-orm'

import { generateToken } from '../../utils/jwt'
import { parseLoginIdentifier } from 'shared/utils/authIdentifier'
import { getObjectsByUser } from '../../utils/objects'
import { createSession, closeZombieSessions } from '../../utils/sessions'
import { getUserPermissionsResponse } from '../../utils/permissions'
import { getUserSettings } from '../../utils/userSettings'
import type { UserSettings } from 'shared/types/userSettings'
import { resolveVisitorId } from '../../utils/visitorGuard'
import { linkVisitorToUser } from '../../utils/visitorRegistry'
import { scheduleVisitorsBroadcast } from '../../utils/visitor-broadcast'
import { logAuth } from '../../utils/fileLogger'

import bcryptjs from 'bcryptjs'

// ============================================
// 1. ZOD-ВАЛИДАЦИЯ ТЕЛА ЗАПРОСА
// ============================================

const LoginBodySchema = z.object({
  // В поле `login` можно передать как логин, так и номер телефона
  login: z.string().min(1, 'Укажите логин или телефон').max(100),
  password: z.string().min(1, 'Пароль обязателен').max(255),
  visitorId: z.string().optional()
})

// ============================================
// 2. ОБРАБОТЧИК
// ============================================

export default eventHandler(async (event) => {
  // ============================================
  // ЧТЕНИЕ И ВАЛИДАЦИЯ ТЕЛА
  // ============================================
  const rawBody = await readBody(event)

  const parseResult = LoginBodySchema.safeParse(rawBody)
  if (!parseResult.success) {
    const issues = parseResult.error.issues
      .map(i => `${i.path.join('.')}: ${i.message}`)
      .join('; ')
    throw createError({
      statusCode: 400,
      statusMessage: `Ошибка валидации: ${issues}`
    })
  }

  const body = parseResult.data

  // Метаданные запроса для сессии
  const ipAddress = getRequestIP(event, { xForwardedFor: true })
  const userAgent = getRequestHeader(event, 'user-agent') || undefined

  // ============================================
  // ПОИСК ПОЛЬЗОВАТЕЛЯ В БД (логин ИЛИ телефон)
  // ============================================
  // Сначала — точное совпадение по логину (как раньше). Если не нашли и
  // введена строка, распознаваемая как полный РФ-номер, — ищем по users.phone
  // (там хранится канонический вид 7XXXXXXXXXX, см. server/api/partner/register.post.ts).
  const identifier = parseLoginIdentifier(body.login)

  let [user] = await db.select().from(users).where(eq(users.login, identifier.login))

  if (!user && identifier.phone) {
    [user] = await db.select().from(users).where(eq(users.phone, identifier.phone))
  }

  if (!user) {
    // 📓 Аудит входов (logs/auth.log): неудачная попытка — нет такого логина.
    // Пароль не пишем никогда; UA обрезаем, чтобы не раздувать файл.
    await logAuth('login-failed', {
      login: identifier.login,
      reason: 'user-not-found',
      ip: ipAddress,
      userAgent: (userAgent || '').slice(0, 200)
    }, 'WARN')

    // Не раскрываем что именно не так (логин или пароль) — защита от перебора
    throw createError({
      statusCode: 401,
      statusMessage: 'Неверные учётные данные'
    })
  }

  // ============================================
  // ПРОВЕРКА ПАРОЛЯ
  // ============================================
  const isPasswordValid = await bcryptjs.compare(body.password, user.password)

  if (!isPasswordValid) {
    // 📓 Аудит входов: логин существует, пароль неверный
    await logAuth('login-failed', {
      login: identifier.login,
      userId: user.id,
      reason: 'bad-password',
      ip: ipAddress,
      userAgent: (userAgent || '').slice(0, 200)
    }, 'WARN')

    throw createError({
      statusCode: 401,
      statusMessage: 'Неверные учётные данные'
    })
  }

  // ============================================
  // ПРОВЕРКА БЛОКИРОВКИ / УДАЛЕНИЯ
  // ============================================
  // Проверяем только ПОСЛЕ верного пароля — чтобы не раскрывать статус аккаунта
  // посторонним (для публичной самостоятельной регистрации партнёров это важно).
  if (user.isBlocked || user.deletedAt) {
    await logAuth('login-failed', {
      login: identifier.login,
      userId: user.id,
      reason: user.isBlocked ? 'blocked' : 'deleted',
      ip: ipAddress,
      userAgent: (userAgent || '').slice(0, 200)
    }, 'WARN')

    throw createError({
      statusCode: 403,
      statusMessage: user.isBlocked ? 'Аккаунт заблокирован' : 'Аккаунт недоступен'
    })
  }

  // ============================================
  // ПОДГОТОВКА JWT-ТОКЕНА
  // ============================================
  const objects = await getObjectsByUser(user.id)

  const tokenPayload = {
    id: user.id,
    login: user.login,
    role: user.role,
    objects: objects.map(o => ({ id: o.id }))
  }

  const token = await generateToken(tokenPayload)

  // ============================================
  // СОЗДАНИЕ СЕССИИ
  // ============================================
  await closeZombieSessions(user.id)
  const session = await createSession(user.id, ipAddress, userAgent)

  // ============================================
  // 👥 СВЯЗЬ АНОНИМНОГО ПОСЕТИТЕЛЯ С ПОЛЬЗОВАТЕЛЕМ
  // ============================================
  // Если сотрудник до входа бродил по публичным страницам (visitor_id cookie),
  // помечаем его анонимный визит как «свой»: в онлайне не будет дубля
  // («Гость» + «Пользователь»), а в истории визитов появится пометка.
  const visitorId = resolveVisitorId(getCookie(event, 'visitor_id') || body.visitorId)
  if (visitorId && linkVisitorToUser(visitorId, user.id, user.name || user.login)) {
    scheduleVisitorsBroadcast()
  }

  // ============================================
  // 🆕 ПОЛУЧЕНИЕ ПРАВ (в одном ответе с логином)
  // ============================================
  // Убираем race condition: клиент получает permissions сразу,
  // не делая отдельный запрос к /api/permissions
  const permissions = await getUserPermissionsResponse(user)

  // ⚙️ Персональные настройки (тема, уведомления) — сразу в ответе логина,
  // чтобы интерфейс применил их без дополнительного запроса.
  // В своём try/catch: сбой настроек не должен ломать вход.
  let settings: UserSettings | undefined
  let settingsSaved = false
  try {
    const stored = await getUserSettings(user.id)
    settings = stored.settings
    settingsSaved = stored.hasSaved
  } catch (settingsError) {
    console.error('[Auth/Login] Не удалось загрузить настройки пользователя:', settingsError)
  }

  // 📓 Аудит входов (logs/auth.log): успешный вход
  await logAuth('login-ok', {
    userId: user.id,
    login: user.login,
    role: user.role,
    ip: ipAddress,
    userAgent: (userAgent || '').slice(0, 200),
    sessionId: session?.sessionId,
    visitorId: visitorId || null
  })


  // ============================================
  // ФОРМИРОВАНИЕ ОТВЕТА
  // ============================================
  return {
    token,
    user: {
      id: user.id,
      login: user.login,
      name: user.name || user.login,
      phone: user.phone ?? null,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      isVerified: true
    },
    sessionId: session?.sessionId,
    permissions, // ← НОВОЕ: права сразу в ответе
    settings,
    settingsSaved
  }
})
