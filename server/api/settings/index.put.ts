// server/api/settings/index.put.ts
/**
 * 📍 Эндпоинт: PUT /api/settings
 *
 * Назначение:
 * - Частичное обновление персональных настроек текущего пользователя (deep-merge).
 * - Семантика патча: ключа нет — не менять; null — сбросить к дефолту;
 *   валидное значение — установить.
 *
 * ⚠️ Метод именно PUT, а не PATCH: CORS-правило `/api/**` в nuxt.config.ts
 * разрешает только GET, POST, PUT, DELETE, OPTIONS.
 * ⚠️ Доступ: middleware уже проверил PROTECTED_PATHS (только свои данные).
 *
 * @body { patch: UserSettingsPatch }
 * @returns { settings: UserSettings, hasSaved: boolean, version: number, message: string }
 */
import { defineEventHandler, readBody, createError } from 'h3'
import { z } from 'zod'
import { getUserSettings, patchUserSettings } from '../../utils/userSettings'
import { USER_SETTINGS_SCHEMA_VERSION } from 'shared/constants/userSettings'
import { UserSettingsPatchSchema } from 'shared/types/userSettings'
import type { DbUser } from '../../utils/permissions'

const BodySchema = z.object({
  patch: UserSettingsPatchSchema,
})

export default defineEventHandler(async (event) => {
  const currentUser = event.context.user as DbUser | undefined
  if (!currentUser) {
    throw createError({ statusCode: 401, statusMessage: 'Требуется авторизация' })
  }

  const rawBody = await readBody(event)
  const parsed = BodySchema.safeParse(rawBody ?? {})
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map(issue => `${issue.path.join('.') || 'patch'}: ${issue.message}`)
      .join('; ')
    throw createError({
      statusCode: 400,
      statusMessage: `Ошибка валидации настроек: ${issues}`,
    })
  }

  const patch = parsed.data.patch

  // Пустой патч — ничего не меняем и не создаём строку в БД впустую
  if (Object.keys(patch).length === 0) {
    const current = await getUserSettings(currentUser.id)
    return {
      ...current,
      version: USER_SETTINGS_SCHEMA_VERSION,
      message: 'Изменений нет',
    }
  }

  const { settings, hasSaved } = await patchUserSettings(currentUser.id, patch)

  return {
    settings,
    hasSaved,
    version: USER_SETTINGS_SCHEMA_VERSION,
    message: 'Настройки сохранены',
  }
})
