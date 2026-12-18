// server/services/yandexWebmaster/settings.ts
/**
 * ⚙️ Настройки сборщика аналитики (таблица analytics_ya_settings, key/value).
 * Переживают перезапуск PM2, в отличие от переменных в памяти.
 */
import { eq } from 'drizzle-orm'
import { db } from '../../db'
import { analyticsYaSettings } from '../../db/schema'

export const SETTING_AUTO_ENABLED = 'auto_enabled'
export const SETTING_AUTO_MESSAGE = 'auto_message'
/** Формат значения: 'YYYY-MM-DD|остаток' — последний остаток квоты из ответа Яндекса */
export const SETTING_QUOTA_REMAINING = 'quota_remaining'

export async function getSetting(key: string): Promise<string | null> {
  const [row] = await db
    .select({ value: analyticsYaSettings.value })
    .from(analyticsYaSettings)
    .where(eq(analyticsYaSettings.key, key))
    .limit(1)
  return row?.value ?? null
}

export async function setSetting(key: string, value: string): Promise<void> {
  const trimmed = value.slice(0, 500)
  await db
    .insert(analyticsYaSettings)
    .values({ key, value: trimmed })
    .onDuplicateKeyUpdate({ set: { value: trimmed } })
}

export async function isAutoEnabled(): Promise<boolean> {
  return (await getSetting(SETTING_AUTO_ENABLED)) === '1'
}
