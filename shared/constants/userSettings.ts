// shared/constants/userSettings.ts
/**
 * ⚙️ Дефолты персональных настроек пользователя.
 *
 * Значения 1-в-1 повторяют поведение, которое было до появления таблицы настроек:
 * - тема CRM-кабинета — тёмная (cookie theme_mode: всё неизвестное → dark);
 * - тема кабинета партнёра — светлая (cookie partner_theme_mode → light);
 * - уведомления о статусах — включены, звук выключен, показ 5 секунд.
 *
 * В БД (user_settings.settings) храним только ОТЛИЧИЯ от этих дефолтов —
 * поэтому изменение дефолта здесь автоматически действует на всех, кто его
 * не переопределял.
 */
import type { UserSettings } from '../types/userSettings'

/** Версия структуры настроек (для будущих миграций формата JSON в БД) */
export const USER_SETTINGS_SCHEMA_VERSION = 1

/** Дефолтные настройки нового пользователя */
export const USER_SETTINGS_DEFAULTS: UserSettings = {
  theme: {
    cabinet: 'dark',
    partner: 'light',
  },
  notifications: {
    userStatus: {
      enabled: true,
      showOnline: true,
      showOffline: true,
      showAFK: true,
      soundEnabled: false,
      duration: 5000,
    },
  },
}
