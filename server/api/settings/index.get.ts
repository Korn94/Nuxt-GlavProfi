// server/api/settings/index.get.ts
/**
 * 📍 Эндпоинт: GET /api/settings
 *
 * Назначение:
 * - Эффективные персональные настройки текущего пользователя
 *   (тема, уведомления и будущие секции): дефолты + сохранённые переопределения.
 *
 * ⚠️ Доступ: middleware уже проверил PROTECTED_PATHS — любой авторизованный
 * пользователь, и только СВОИ данные (userId из event.context.user, не из запроса).
 *
 * @returns { settings: UserSettings, hasSaved: boolean, version: number }
 */
import { defineEventHandler, createError } from 'h3'
import { getUserSettings } from '../../utils/userSettings'
import { USER_SETTINGS_SCHEMA_VERSION } from 'shared/constants/userSettings'
import type { DbUser } from '../../utils/permissions'

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const { settings, hasSaved } = await getUserSettings(currentUser.id)

  return {
    settings,
    hasSaved,
    version: USER_SETTINGS_SCHEMA_VERSION,
  }
})
