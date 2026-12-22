// app/utils/partnerTheme.ts
// Тема кабинета партнёра (/cabinet/partner): чистые хелперы без побочных эффектов.
// Используются стором stores/settings/partnerTheme.ts и unit-тестами
// (tests/partner-theme.test.ts).

/** Режим темы кабинета партнёра: светлая (как было) или тёмная (как в админке) */
export type PartnerThemeMode = 'light' | 'dark'

/**
 * Cookie с выбранной темой кабинета партнёра.
 *
 * ⚠️ Отдельная от админской `theme_mode` (stores/settings/theme.ts): у партнёра
 * дефолт — светлая, у админки — тёмная, и выбор в одном кабинете не должен
 * перетирать другой. Когда появится таблица настроек пользователей, cookie
 * станет лишь зеркалом серверного значения — см. stores/settings/partnerTheme.ts.
 */
export const PARTNER_THEME_COOKIE = 'partner_theme_mode'

/** Светлая тема — поведение «как есть сейчас» по умолчанию */
export const PARTNER_THEME_DEFAULT: PartnerThemeMode = 'light'

/** Любое значение → валидный режим (всё неизвестное трактуем как светлую) */
export function normalizePartnerTheme(value: unknown): PartnerThemeMode {
  return value === 'dark' ? 'dark' : PARTNER_THEME_DEFAULT
}

/** Инверсия режима для переключателя */
export function togglePartnerTheme(mode: PartnerThemeMode): PartnerThemeMode {
  return mode === 'dark' ? 'light' : 'dark'
}

/** Подпись кнопки переключения: показывает, КУДА переключим (как в админке) */
export function partnerThemeToggleLabel(mode: PartnerThemeMode): string {
  return mode === 'dark' ? 'Светлая тема' : 'Тёмная тема'
}

/** Иконка кнопки переключения (mdi) */
export function partnerThemeToggleIcon(mode: PartnerThemeMode): string {
  return mode === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'
}
