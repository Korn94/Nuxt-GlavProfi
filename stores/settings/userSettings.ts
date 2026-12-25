// stores/settings/userSettings.ts
/**
 * ⚙️ Персональные настройки пользователя (тема, уведомления, ...).
 *
 * Источник правды — БД (таблица user_settings, API /api/settings).
 * Дефолты и нормализация — shared/constants|utils/userSettings.ts.
 *
 * Поток данных:
 * - при входе/проверке сессии настройки приходят в ответе auth-эндпоинта
 *   (authStore.init/login/impersonate) → applyFromServer();
 * - fallback — GET /api/settings (load());
 * - изменения — patch() (оптимистично + откат при ошибке) / reset();
 * - при выходе/смене пользователя — clear() (через resetSessionStores).
 *
 * Тема прокидывается в stores/settings/theme.ts и partnerTheme.ts
 * (state + класс на body + cookie-зеркало для SSR).
 */
import { defineStore } from 'pinia'
import { useCookie } from 'nuxt/app'
import { useApi } from '~/composables/useApi'
import { useNotifications } from '~/composables/useNotifications'
import { USER_SETTINGS_DEFAULTS } from 'shared/constants/userSettings'
import {
  applyUserSettingsPatch,
  diffUserSettings,
  normalizeUserSettings
} from 'shared/utils/userSettings'
import { PARTNER_THEME_COOKIE, normalizePartnerTheme } from '~/utils/partnerTheme'
import type { UserSettings, UserSettingsPatch } from 'shared/types/userSettings'
import { useThemeStore } from './theme'
import { usePartnerThemeStore } from './partnerTheme'

/** Cookie-зеркало темы CRM-кабинета (хранение до появления таблицы настроек) */
const CABINET_THEME_COOKIE = 'theme_mode'

interface UserSettingsResponse {
  settings: UserSettings
  hasSaved?: boolean
  version?: number
  message?: string
}

interface UserSettingsState {
  settings: UserSettings
  /** Настройки загружены с сервера (из auth-ответа или GET /api/settings) */
  loaded: boolean
  /** У пользователя есть сохранённые переопределения в БД */
  hasSaved: boolean
  isSaving: boolean
  error: string | null
}

function cloneDefaults(): UserSettings {
  return normalizeUserSettings(USER_SETTINGS_DEFAULTS)
}

/** Прочитать значение cookie (безопасно для SSR и вне Nuxt-контекста) */
function readCookieValue(name: string): string | null {
  try {
    const value = useCookie<string | null>(name).value
    return value ?? null
  } catch {
    return null
  }
}

/**
 * Разовый перенос выбора темы из cookie (хранение до появления таблицы)
 * в патч настроек. Возвращает null, если переносить нечего
 * (cookie нет или значение совпадает с эффективным).
 */
function buildLegacyThemePatch(effective: UserSettings): UserSettingsPatch | null {
  const cabinetCookie = readCookieValue(CABINET_THEME_COOKIE)
  const partnerCookie = readCookieValue(PARTNER_THEME_COOKIE)

  const theme: NonNullable<UserSettingsPatch['theme']> = {}

  if (cabinetCookie !== null) {
    // Нормализация как в stores/settings/theme.ts: всё неизвестное → dark
    const legacyCabinet = cabinetCookie === 'light' ? 'light' : 'dark'
    if (legacyCabinet !== effective.theme.cabinet) theme.cabinet = legacyCabinet
  }
  if (partnerCookie !== null) {
    const legacyPartner = normalizePartnerTheme(partnerCookie)
    if (legacyPartner !== effective.theme.partner) theme.partner = legacyPartner
  }

  return Object.keys(theme).length > 0 ? { theme } : null
}

export const useUserSettingsStore = defineStore('userSettings', {
  state: (): UserSettingsState => ({
    settings: cloneDefaults(),
    loaded: false,
    hasSaved: false,
    isSaving: false,
    error: null,
  }),

  getters: {
    theme: (state) => state.settings.theme,
    notifications: (state) => state.settings.notifications,
    userStatusNotifications: (state) => state.settings.notifications.userStatus,
  },

  actions: {
    /**
     * Применить настройки, пришедшие с сервера
     * (auth/check, login, impersonate или GET/PUT /api/settings).
     *
     * Если у пользователя ещё нет строки в БД (hasSaved: false), на клиенте
     * переносим выбор темы из старых cookie — чтобы не потерять его после релиза.
     */
    applyFromServer(rawSettings: unknown, hasSaved = false) {
      let effective = normalizeUserSettings(rawSettings)

      let legacyPatch: UserSettingsPatch | null = null
      if (!hasSaved && process.client) {
        legacyPatch = buildLegacyThemePatch(effective)
        if (legacyPatch) {
          effective = normalizeUserSettings(
            applyUserSettingsPatch(diffUserSettings(effective), legacyPatch)
          )
        }
      }

      this.settings = effective
      this.hasSaved = hasSaved
      this.loaded = true
      this.error = null
      this.syncThemeStores()

      if (legacyPatch) {
        void this.patch(legacyPatch)
      }
    },

    /** Разложить тему из настроек по theme-сторам (state + body + cookie-зеркало) */
    syncThemeStores() {
      useThemeStore().syncFromSettings(this.settings.theme.cabinet)
      usePartnerThemeStore().syncFromSettings(this.settings.theme.partner)
    },

    /** Загрузить настройки с сервера (fallback, если auth-ответ пришёл без них) */
    async load(): Promise<UserSettings | null> {
      try {
        const api = useApi()
        const res = await api.get<UserSettingsResponse>('/api/settings')
        this.applyFromServer(res.settings, res.hasSaved === true)
        return this.settings
      } catch (error) {
        console.error('[UserSettingsStore] Не удалось загрузить настройки:', error)
        this.error = 'Не удалось загрузить настройки'
        return null
      }
    },

    /**
     * Сохранить частичный патч настроек.
     * Оптимистично применяем локально (та же логика merge, что на сервере),
     * при ошибке — откат к предыдущему состоянию.
     */
    async patch(patch: UserSettingsPatch): Promise<boolean> {
      const previousSettings = this.settings
      const previousHasSaved = this.hasSaved

      this.settings = normalizeUserSettings(
        applyUserSettingsPatch(diffUserSettings(this.settings), patch)
      )
      this.syncThemeStores()

      this.isSaving = true
      this.error = null
      try {
        const api = useApi()
        const res = await api.put<UserSettingsResponse>('/api/settings', { patch })
        if (res?.settings) {
          this.applyFromServer(res.settings, res.hasSaved === true)
        }
        return true
      } catch (error) {
        console.error('[UserSettingsStore] Не удалось сохранить настройки:', error)
        this.settings = previousSettings
        this.hasSaved = previousHasSaved
        this.syncThemeStores()
        this.error = 'Не удалось сохранить настройки'

        // 403 уже показывает useApi («нет прав» — например, режим просмотра)
        const statusCode = (error as { statusCode?: number })?.statusCode
        if (process.client && statusCode !== 403) {
          useNotifications().error('Не удалось сохранить настройки', 'Ошибка')
        }
        return false
      } finally {
        this.isSaving = false
      }
    },

    /** Сбросить все настройки к значениям по умолчанию (переопределения удаляются) */
    async reset(): Promise<boolean> {
      const previousSettings = this.settings
      const previousHasSaved = this.hasSaved

      this.settings = cloneDefaults()
      this.hasSaved = false
      this.syncThemeStores()

      this.isSaving = true
      this.error = null
      try {
        const api = useApi()
        const res = await api.post<UserSettingsResponse>('/api/settings/reset')
        if (res?.settings) {
          this.applyFromServer(res.settings, res.hasSaved === true)
        }
        return true
      } catch (error) {
        console.error('[UserSettingsStore] Не удалось сбросить настройки:', error)
        this.settings = previousSettings
        this.hasSaved = previousHasSaved
        this.syncThemeStores()
        this.error = 'Не удалось сбросить настройки'

        const statusCode = (error as { statusCode?: number })?.statusCode
        if (process.client && statusCode !== 403) {
          useNotifications().error('Не удалось сбросить настройки', 'Ошибка')
        }
        return false
      } finally {
        this.isSaving = false
      }
    },

    /**
     * Сброс при выходе/смене пользователя
     * (вызывается из resetSessionStores, см. app/utils/resetStores.ts).
     */
    clear() {
      this.settings = cloneDefaults()
      this.loaded = false
      this.hasSaved = false
      this.isSaving = false
      this.error = null
      this.syncThemeStores()
    },
  },
})
