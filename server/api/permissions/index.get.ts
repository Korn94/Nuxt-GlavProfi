// server/api/permissions/index.get.ts
/**
 * 📍 Эндпоинт: GET /api/permissions
 *
 * Назначение:
 * - Получить права текущего пользователя
 * - Перезагрузка прав без полного reinit: сокет-событие `permissions:changed`
 *   (authStore.reloadPermissions) и страница настроек прав
 * - Fallback для authStore.init(): основной источник прав теперь — /api/auth/check
 *   (отдаёт `permissions` тем же ответом), сюда клиент идёт, только если поля нет
 *
 * ⚠️ Публичный эндпоинт (в PUBLIC_PATHS мидлвара) — САМ проверяет токен.
 * Это позволяет клиенту мягко обработать 401 (разлогинить пользователя).
 *
 * Новая модель прав (без canView):
 * - Возвращает только видимые страницы (с хотя бы одним действием)
 * - View-only страницы (dashboard, online, test) возвращаются если canView=true в БД
 * - Клиент определяет видимость по наличию страницы в ответе
 *
 * @returns { role, level, pages }
 */
import { defineEventHandler, createError } from 'h3'
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { users } from '../../db/schema'
import { verifyToken } from '../../utils/jwt'
import { extractJwt } from '../../utils/cookies'
import { getUserPermissionsResponse } from '../../utils/permissions'
import { resolveEffectiveUser } from '../../utils/impersonation'

export default defineEventHandler(async (event) => {
  // ============================================
  // 1. ИЗВЛЕЧЕНИЕ И ВЕРИФИКАЦИЯ ТОКЕНА
  // ============================================
  const token = extractJwt(event)
  if (!token) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Требуется авторизация'
    })
  }

  const payload = await verifyToken(token).catch(() => {
    throw createError({
      statusCode: 401,
      statusMessage: 'Недействительный или истёкший токен'
    })
  })

  if (typeof payload.id !== 'number') {
    throw createError({
      statusCode: 401,
      statusMessage: 'Неверный формат токена'
    })
  }

  // ============================================
  // 2. ПОЛУЧЕНИЕ ПОЛЬЗОВАТЕЛЯ ИЗ БД
  // ============================================
  const [realUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, payload.id))
    .limit(1)

  if (!realUser) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Пользователь не найден'
    })
  }

  // ============================================
  // 3. ВОЗВРАТ ПРАВ
  // ============================================
  // getUserPermissionsResponse использует кэш (5 мин TTL)
  // и возвращает role + level + pages (только видимые страницы)
  //
  // ⚠️ Новая модель (без canView):
  // - В pages только те страницы, которые видны пользователю
  // - Видимость определяется наличием хотя бы одного действия
  // - View-only страницы (dashboard, online, test) включаются если canView=true в БД
  // 🎭 Имперсонация: отдаём права целевого пользователя при просмотре «от имени»
  const resolved = await resolveEffectiveUser(event, realUser)

  return await getUserPermissionsResponse(resolved.user)
})
