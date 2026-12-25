// shared/types/userSettings.ts
/**
 * ⚙️ Персональные настройки пользователя: Zod-схемы и типы.
 *
 * Единый источник истины для:
 * - эффективных настроек (UserSettings) — то, что получает клиент;
 * - патча изменений (UserSettingsPatch) — то, что уходит в PUT /api/settings
 *   и хранится в БД в user_settings.settings (только переопределения от дефолтов).
 *
 * ⚠️ При добавлении новой настройки обновлять нужно ТОЛЬКО реестр:
 * - эту схему (UserSettingsSchema + UserSettingsPatchSchema);
 * - дефолты в shared/constants/userSettings.ts;
 * - normalize/apply в shared/utils/userSettings.ts.
 * Миграции БД не нужны: у существующих пользователей ключа нет,
 * слияние с дефолтами подставит значение автоматически.
 *
 * Импорт:
 *   import { UserSettingsSchema, type UserSettings } from 'shared/types/userSettings'
 */
import { z } from 'zod'

// ============================================
// 🎨 ТЕМА
// ============================================

/** Режим цветовой темы */
export const ThemeModeSchema = z.enum(['light', 'dark'])
export type UserThemeMode = z.infer<typeof ThemeModeSchema>

// ============================================
// 🔔 УВЕДОМЛЕНИЯ
// ============================================

/** Границы длительности показа уведомления (мс) */
export const USER_SETTINGS_DURATION_MIN = 1000
export const USER_SETTINGS_DURATION_MAX = 30000

/** Уведомления о статусах других пользователей (онлайн / офлайн / AFK) */
export const UserStatusNotificationsSchema = z.object({
  enabled: z.boolean(),
  showOnline: z.boolean(),
  showOffline: z.boolean(),
  showAFK: z.boolean(),
  soundEnabled: z.boolean(),
  duration: z.number().int().min(USER_SETTINGS_DURATION_MIN).max(USER_SETTINGS_DURATION_MAX),
})

// ============================================
// 📦 ПОЛНЫЕ НАСТРОЙКИ (эффективные)
// ============================================

/**
 * Эффективные персональные настройки = дефолты + валидные переопределения.
 * 🔮 Новые секции (ui, boards, dashboard, ...) добавляются сюда.
 */
export const UserSettingsSchema = z.object({
  theme: z.object({
    cabinet: ThemeModeSchema, // CRM-кабинет (админка/сотрудники) — дефолт dark
    partner: ThemeModeSchema, // кабинет партнёра — дефолт light
  }),
  notifications: z.object({
    userStatus: UserStatusNotificationsSchema,
  }),
})
export type UserSettings = z.infer<typeof UserSettingsSchema>

// ============================================
// 🩹 ПАТЧ (то, что приходит в PUT /api/settings)
// ============================================

/**
 * Семантика патча:
 * - ключа нет (undefined) — не менять;
 * - null у ключа или у всей секции — сбросить к дефолту;
 * - валидное значение — установить.
 */
export const UserStatusNotificationsPatchSchema = z.object({
  enabled: z.boolean().nullish(),
  showOnline: z.boolean().nullish(),
  showOffline: z.boolean().nullish(),
  showAFK: z.boolean().nullish(),
  soundEnabled: z.boolean().nullish(),
  duration: z
    .number()
    .int()
    .min(USER_SETTINGS_DURATION_MIN)
    .max(USER_SETTINGS_DURATION_MAX)
    .nullish(),
})
export type UserStatusNotificationsPatch = z.infer<typeof UserStatusNotificationsPatchSchema>

/** Глубоко частичный патч настроек (неизвестные ключи zod отбрасывает) */
export const UserSettingsPatchSchema = z.object({
  theme: z.object({
    cabinet: ThemeModeSchema.nullish(),
    partner: ThemeModeSchema.nullish(),
  }).nullish(),
  notifications: z.object({
    userStatus: UserStatusNotificationsPatchSchema.nullish(),
  }).nullish(),
})
export type UserSettingsPatch = z.infer<typeof UserSettingsPatchSchema>
