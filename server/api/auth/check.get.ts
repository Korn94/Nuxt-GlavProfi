/**
 * 📍 Эндпоинт: GET /api/auth/check
 * 
 * Назначение:
 * - Фоновая проверка валидности токена после гидратации стора
 * - Возврат полных данных пользователя при успешной верификации
 * - Используется в `authStore.init()` для восстановления сессии после F5
 * 
 * ⚠️ ВАЖНО: Эндпоинт находится в `PUBLIC_PATHS` мидлвара,
 * поэтому он САМ отвечает за проверку токена и возврат 401 при ошибке.
 * Это позволяет клиенту мягко обработать ситуацию (разлогинить пользователя).
 * 
 * @returns { user, impersonating, impersonator, permissions } при успехе
 * @throws 401 при отсутствии/невалидности токена
 * 
 * Примеры ответов:
 * ✅ Успех: { user: { id: 1, login: "admin", role: "admin", name: "Александр", ... }, permissions: { role, level, pages } }
 * ❌ Ошибка: 401 Unauthorized
 *
 * ⚡ С P1 здесь же отдаются права пользователя (`permissions`), чтобы
 * `authStore.init()` делал один запрос вместо двух (/api/auth/check +
 * /api/permissions). Отдельный `/api/permissions` остаётся:
 * - fallback для клиента, если `permissions` в ответе нет;
 * - для `reloadPermissions()` (сокет-событие `permissions:changed`, настройки прав).
 */

import { defineEventHandler, createError } from 'h3'
import { db } from '../../db'
import { users } from '../../db/schema'
import { eq } from 'drizzle-orm'
import { verifyToken } from '../../utils/jwt'
import { extractJwt } from '../../utils/cookies' // ✅ Централизованный хелпер парсинга куки
import { resolveEffectiveUser } from '../../utils/impersonation'
import { getUserPermissionsResponse } from '../../utils/permissions'
import { getUserSettings } from '../../utils/userSettings'
import type { UserPermissionsResponse } from 'shared/types/permissions'
import type { UserSettings } from 'shared/types/userSettings'

export default defineEventHandler(async (event) => {
  // ============================================
  // 1. ИЗВЛЕЧЕНИЕ ТОКЕНА
  // ============================================
  // ✅ Используем централизованный хелпер (поддержка старого и нового формата куки)
  const token = extractJwt(event)

  // Если токена нет — это ошибка для этого эндпоинта (он предназначен только для проверки авторизации)
  if (!token) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  try {
    // ============================================
    // 2. ВЕРИФИКАЦИЯ ТОКЕНА
    // ============================================
    const payload = await verifyToken(token)
    
    // ✅ Строгая проверка формата payload.id (защита от невалидных токенов)
    if (typeof payload.id !== 'number') {
      console.log('[Auth/Check] ⚠️ Токен содержит некорректный payload.id')
      throw createError({ statusCode: 401, statusMessage: 'Неверный формат токена' })
    }

    // ============================================
    // 3. ПОЛУЧЕНИЕ ДАННЫХ ПОЛЬЗОВАТЕЛЯ ИЗ БД
    // ============================================
    const [realUser] = await db.select().from(users).where(eq(users.id, payload.id))
    
    if (!realUser) {
      console.log(`[Auth/Check] ⚠️ Пользователь с ID ${payload.id} не найден в БД`)
      throw createError({ statusCode: 401, statusMessage: 'Пользователь не найден' })
    }

    // ============================================
    // 4. ИМПЕРСОНАЦИЯ + ФОРМИРОВАНИЕ ОТВЕТА
    // ============================================
    // ✅ Возвращаем данные в формате, ожидаемом authStore.
    // Если админ смотрит «от имени» пользователя — отдаём целевого пользователя
    // и метаданные имперсонации (клиент восстановит режим просмотра после F5).
    const resolved = await resolveEffectiveUser(event, realUser)

    // ============================================
    // 4.1. ПРАВА ПОЛЬЗОВАТЕЛЯ (для одного запроса в init())
    // ============================================
    // ⚠️ В СВОЁМ try/catch, а не в общем: внешний catch превращает любую ошибку
    // в 401, и сбой выборки прав разлогинивал бы пользователя. Без `permissions`
    // клиент просто сделает fallback-запрос к /api/permissions.
    let permissions: UserPermissionsResponse | undefined
    try {
      // Внутри — кэш 5 минут (permissionsCache), так что лишнего DB-цикла нет:
      // раньше init() всё равно запрашивал /api/permissions параллельно.
      permissions = await getUserPermissionsResponse(resolved.user)
    } catch (permError) {
      console.error('[Auth/Check] Не удалось загрузить права пользователя:', permError)
    }

    // ============================================
    // 4.2. ПЕРСОНАЛЬНЫЕ НАСТРОЙКИ (тема, уведомления)
    // ============================================
    // Отдаём тем же ответом, чтобы authStore.init() применил тему из БД ещё
    // на SSR/гидратации — без отдельного запроса и без мигания темы.
    // ⚠️ В своём try/catch: сбой настроек не должен превращаться в 401.
    let settings: UserSettings | undefined
    let settingsSaved = false
    try {
      const stored = await getUserSettings(resolved.user.id)
      settings = stored.settings
      settingsSaved = stored.hasSaved
    } catch (settingsError) {
      console.error('[Auth/Check] Не удалось загрузить настройки пользователя:', settingsError)
    }

    return {
      user: {
        id: resolved.user.id,
        login: resolved.user.login,
        role: resolved.user.role,
        name: resolved.user.name,
        phone: resolved.user.phone ?? null,
        createdAt: resolved.user.createdAt,
        updatedAt: resolved.user.updatedAt
      },
      impersonating: resolved.impersonating,
      impersonator: resolved.realUser
        ? {
            id: resolved.realUser.id,
            name: resolved.realUser.name || resolved.realUser.login,
            login: resolved.realUser.login,
            role: resolved.realUser.role
          }
        : null,
      permissions,
      settings,
      settingsSaved
    }
  } catch (error) {
    // ============================================
    // 5. ОБРАБОТКА ОШИБОК
    // ============================================
    // Логируем детали на сервере (для отладки)
    console.error('[Auth/Check] Ошибка проверки токена:', error)
    
    // ✅ Не раскрываем детали ошибки клиенту — возвращаем общий 401
    // Клиент (authStore) сам решит, как обработать эту ситуацию
    throw createError({ statusCode: 401, statusMessage: 'Недействительный токен' })
  }
})
