// server/api/settings/reset.post.ts
/**
 * 📍 Эндпоинт: POST /api/settings/reset
 *
 * Назначение:
 * - Сброс персональных настроек текущего пользователя к дефолтам
 *   (удаляет строку user_settings — переопределений больше нет).
 *
 * ⚠️ Доступ: middleware уже проверил PROTECTED_PATHS (только свои данные).
 *
 * @returns { settings: UserSettings, hasSaved: boolean, version: number, message: string }
 */
import { defineEventHandler, createError } from 'h3'
import { resetUserSettings } from '../../utils/userSettings'
import { USER_SETTINGS_SCHEMA_VERSION } from 'shared/constants/userSettings'
import type { DbUser } from '../../utils/permissions'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const { settings, hasSaved } = await resetUserSettings(currentUser.id)

  return {
    settings,
    hasSaved,
    version: USER_SETTINGS_SCHEMA_VERSION,
    message: 'Настройки сброшены к значениям по умолчанию',
  }
})
