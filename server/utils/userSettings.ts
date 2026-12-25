// server/utils/userSettings.ts
/**
 * ⚙️ Серверные хелперы персональных настроек (таблица user_settings).
 *
 * Модель хранения:
 * - строка одна на пользователя (UNIQUE user_id), удаляется каскадом вместе с users;
 * - в `settings` лежит UserSettingsPatch — только переопределения от дефолтов;
 * - наружу (в API/auth-ответы) всегда отдаются ЭФФЕКТИВНЫЕ настройки:
 *   дефолты + сохранённые переопределения (normalizeUserSettings).
 *
 * Запись — read-modify-write в транзакции с блокировкой строки (SELECT ... FOR UPDATE):
 * несколько вкладок, одновременно меняющих разные настройки, не затирают друг друга.
 */
import { eq } from 'drizzle-orm'
import { db } from '../db'
import { userSettings } from '../db/schema'
import { formatMySQLDate } from './sessions'
import { USER_SETTINGS_SCHEMA_VERSION } from 'shared/constants/userSettings'
import { applyUserSettingsPatch, normalizeUserSettings } from 'shared/utils/userSettings'
import type { UserSettings, UserSettingsPatch } from 'shared/types/userSettings'

export interface UserSettingsPayload {
  /** Эффективные настройки (дефолты + переопределения пользователя) */
  settings: UserSettings
  /** Есть ли у пользователя сохранённые переопределения (строка в БД) */
  hasSaved: boolean
}

/**
 * Прочитать эффективные настройки пользователя.
 * Строки нет → дефолты (hasSaved: false).
 */
export async function getUserSettings(userId: number): Promise<UserSettingsPayload> {
  const [row] = await db
    .select({ settings: userSettings.settings })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1)

  if (!row) {
    return { settings: normalizeUserSettings(null), hasSaved: false }
  }

  return { settings: normalizeUserSettings(row.settings), hasSaved: true }
}

/**
 * Применить патч настроек (deep-merge; null в патче = сброс ключа/секции к дефолту).
 * Патч должен быть уже провалидирован (UserSettingsPatchSchema) на входе API.
 */
export async function patchUserSettings(
  userId: number,
  patch: UserSettingsPatch
): Promise<UserSettingsPayload> {
  return db.transaction(async (tx) => {
    // Блокируем строку на время read-modify-write: параллельные запросы
    // (несколько вкладок/устройств) не затирают изменения друг друга.
    const [row] = await tx
      .select({ id: userSettings.id, settings: userSettings.settings })
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1)
      .for('update')

    const nextStored = applyUserSettingsPatch(row?.settings ?? null, patch)
    const now = formatMySQLDate(new Date())

    if (row) {
      await tx
        .update(userSettings)
        .set({ settings: nextStored, updatedAt: now })
        .where(eq(userSettings.id, row.id))
    } else {
      // onDuplicateKeyUpdate — страховка от гонки «две вкладки одновременно
      // создают первую строку настроек» (иначе 500 по unique-индексу).
      await tx
        .insert(userSettings)
        .values({
          userId,
          settings: nextStored,
          version: USER_SETTINGS_SCHEMA_VERSION,
          updatedAt: now,
        })
        .onDuplicateKeyUpdate({
          set: { settings: nextStored, updatedAt: now },
        })
    }

    return { settings: normalizeUserSettings(nextStored), hasSaved: true }
  })
}

/** Сбросить настройки пользователя к дефолтам (удалить переопределения) */
export async function resetUserSettings(userId: number): Promise<UserSettingsPayload> {
  await db.delete(userSettings).where(eq(userSettings.userId, userId))
  return { settings: normalizeUserSettings(null), hasSaved: false }
}
