// shared/utils/userSettings.ts
/**
 * ⚙️ Чистые функции работы с персональными настройками.
 *
 * Используются и клиентом (Pinia-стор, оптимистичные обновления), и сервером
 * (API настроек, auth-эндпоинты), и unit-тестами (tests/user-settings.test.ts).
 *
 * Модель хранения:
 * - в БД лежит UserSettingsPatch — только переопределения от дефолтов;
 * - эффективные настройки = normalizeUserSettings(stored) (дефолты + валидные значения);
 * - канонический вид переопределений = diffUserSettings(effective) (совпадающее
 *   с дефолтом не хранится, пустые секции не создаются);
 * - применение изменений = applyUserSettingsPatch(stored, patch).
 *
 * Fail-safe: неизвестные ключи и мусорные значения игнорируются (берётся дефолт).
 */
import { USER_SETTINGS_DEFAULTS } from '../constants/userSettings'
import {
  ThemeModeSchema,
  USER_SETTINGS_DURATION_MAX,
  USER_SETTINGS_DURATION_MIN,
  type UserSettings,
  type UserSettingsPatch,
  type UserThemeMode
} from '../types/userSettings'

type UnknownRecord = Record<string, unknown>

type ThemePatch = NonNullable<UserSettingsPatch['theme']>
type NotificationsPatch = NonNullable<UserSettingsPatch['notifications']>
type UserStatusPatch = NonNullable<NotificationsPatch['userStatus']>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function pickThemeMode(value: unknown, fallback: UserThemeMode): UserThemeMode {
  const parsed = ThemeModeSchema.safeParse(value)
  return parsed.success ? parsed.data : fallback
}

function pickBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function pickDuration(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.round(value)
  if (rounded < USER_SETTINGS_DURATION_MIN || rounded > USER_SETTINGS_DURATION_MAX) return fallback
  return rounded
}

/**
 * Эффективные настройки: дефолты + валидные сохранённые переопределения.
 * Любое неизвестное значение заменяется дефолтом (никогда не бросает).
 */
export function normalizeUserSettings(raw: unknown): UserSettings {
  const source: UnknownRecord = isRecord(raw) ? raw : {}
  const theme: UnknownRecord = isRecord(source.theme) ? source.theme : {}
  const notifications: UnknownRecord = isRecord(source.notifications) ? source.notifications : {}
  const userStatus: UnknownRecord = isRecord(notifications.userStatus) ? notifications.userStatus : {}
  const d = USER_SETTINGS_DEFAULTS

  return {
    theme: {
      cabinet: pickThemeMode(theme.cabinet, d.theme.cabinet),
      partner: pickThemeMode(theme.partner, d.theme.partner),
    },
    notifications: {
      userStatus: {
        enabled: pickBoolean(userStatus.enabled, d.notifications.userStatus.enabled),
        showOnline: pickBoolean(userStatus.showOnline, d.notifications.userStatus.showOnline),
        showOffline: pickBoolean(userStatus.showOffline, d.notifications.userStatus.showOffline),
        showAFK: pickBoolean(userStatus.showAFK, d.notifications.userStatus.showAFK),
        soundEnabled: pickBoolean(userStatus.soundEnabled, d.notifications.userStatus.soundEnabled),
        duration: pickDuration(userStatus.duration, d.notifications.userStatus.duration),
      },
    },
  }
}

/**
 * Переопределения относительно дефолтов — канонический вид для хранения в БД.
 * Значения, совпадающие с дефолтом, не сохраняются; пустые секции не создаются.
 */
export function diffUserSettings(settings: UserSettings): UserSettingsPatch {
  const d = USER_SETTINGS_DEFAULTS
  const patch: UserSettingsPatch = {}

  const theme: ThemePatch = {}
  if (settings.theme.cabinet !== d.theme.cabinet) theme.cabinet = settings.theme.cabinet
  if (settings.theme.partner !== d.theme.partner) theme.partner = settings.theme.partner
  if (Object.keys(theme).length > 0) patch.theme = theme

  const us = settings.notifications.userStatus
  const dus = d.notifications.userStatus
  const userStatus: UserStatusPatch = {}
  if (us.enabled !== dus.enabled) userStatus.enabled = us.enabled
  if (us.showOnline !== dus.showOnline) userStatus.showOnline = us.showOnline
  if (us.showOffline !== dus.showOffline) userStatus.showOffline = us.showOffline
  if (us.showAFK !== dus.showAFK) userStatus.showAFK = us.showAFK
  if (us.soundEnabled !== dus.soundEnabled) userStatus.soundEnabled = us.soundEnabled
  if (us.duration !== dus.duration) userStatus.duration = us.duration
  if (Object.keys(userStatus).length > 0) patch.notifications = { userStatus }

  return patch
}

/**
 * Применить патч к сохранённым переопределениям.
 *
 * Семантика патча:
 * - ключа нет / undefined — не менять;
 * - null у ключа или у всей секции — сбросить к дефолту;
 * - валидное значение — установить (совпало с дефолтом → переопределение снимается).
 *
 * Возвращает НОВЫЕ переопределения (канонический diff от дефолтов).
 */
export function applyUserSettingsPatch(
  stored: UserSettingsPatch | null | undefined,
  patch: UserSettingsPatch | null | undefined
): UserSettingsPatch {
  const effective = normalizeUserSettings(stored)
  const next: UserSettings = {
    theme: { ...effective.theme },
    notifications: { userStatus: { ...effective.notifications.userStatus } },
  }
  const d = USER_SETTINGS_DEFAULTS

  const rawPatch: unknown = patch
  if (isRecord(rawPatch)) {
    // ── Тема ──────────────────────────────────────────────
    if (rawPatch.theme === null) {
      next.theme = { ...d.theme }
    } else if (isRecord(rawPatch.theme)) {
      applyThemePatch(next.theme, rawPatch.theme)
    }

    // ── Уведомления ───────────────────────────────────────
    if (rawPatch.notifications === null) {
      next.notifications = { userStatus: { ...d.notifications.userStatus } }
    } else if (isRecord(rawPatch.notifications)) {
      if (rawPatch.notifications.userStatus === null) {
        next.notifications.userStatus = { ...d.notifications.userStatus }
      } else if (isRecord(rawPatch.notifications.userStatus)) {
        applyUserStatusPatch(next.notifications.userStatus, rawPatch.notifications.userStatus)
      }
    }
  }

  return diffUserSettings(next)
}

function applyThemePatch(target: UserSettings['theme'], patch: UnknownRecord): void {
  const d = USER_SETTINGS_DEFAULTS.theme
  for (const key of ['cabinet', 'partner'] as const) {
    const value = patch[key]
    if (value === undefined) continue
    if (value === null) {
      target[key] = d[key]
      continue
    }
    const parsed = ThemeModeSchema.safeParse(value)
    if (parsed.success) target[key] = parsed.data
  }
}

function applyUserStatusPatch(
  target: UserSettings['notifications']['userStatus'],
  patch: UnknownRecord
): void {
  const d = USER_SETTINGS_DEFAULTS.notifications.userStatus
  const booleanKeys = ['enabled', 'showOnline', 'showOffline', 'showAFK', 'soundEnabled'] as const

  for (const key of booleanKeys) {
    const value = patch[key]
    if (value === undefined) continue
    if (value === null) {
      target[key] = d[key]
      continue
    }
    if (typeof value === 'boolean') target[key] = value
  }

  const duration = patch.duration
  if (duration === undefined) return
  if (duration === null) {
    target.duration = d.duration
    return
  }
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    const rounded = Math.round(duration)
    if (rounded >= USER_SETTINGS_DURATION_MIN && rounded <= USER_SETTINGS_DURATION_MAX) {
      target.duration = rounded
    }
  }
}
