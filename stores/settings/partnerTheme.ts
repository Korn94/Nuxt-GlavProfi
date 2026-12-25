// stores/settings/partnerTheme.ts
/**
 * 🎨 Тема кабинета партнёра (/cabinet/partner): светлая (как было) / тёмная (как в админке).
 *
 * 💾 ХРАНЕНИЕ ВЫБОРА:
 * - источник правды — персональные настройки пользователя в БД (theme.partner,
 *   таблица user_settings, см. stores/settings/userSettings.ts);
 * - cookie `partner_theme_mode` — только ЗЕРКАЛО (первый кадр SSR / фолбэк,
 *   пока настройки не загружены);
 * - отдельная от админской `theme_mode` (stores/settings/theme.ts) — у партнёра
 *   дефолт светлая, у админки тёмная.
 *
 * Лейаут и компоненты кабинета партнёра работают только с `mode`/`isDark`/
 * `toggleTheme` — их менять не нужно.
 */
import { defineStore } from 'pinia'
import { useCookie } from 'nuxt/app'
import {
  PARTNER_THEME_COOKIE,
  PARTNER_THEME_DEFAULT,
  normalizePartnerTheme,
  togglePartnerTheme,
  type PartnerThemeMode,
} from '~/utils/partnerTheme'
import { useUserSettingsStore } from './userSettings'

/** Срок жизни cookie-зеркала с выбором темы — 1 год */
const PARTNER_THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/**
 * Прочитать тему из cookie-зеркала (безопасно для SSR и вне Nuxt-контекста).
 */
function readPartnerThemeCookie(): PartnerThemeMode {
  try {
    return normalizePartnerTheme(useCookie<PartnerThemeMode | null>(PARTNER_THEME_COOKIE).value)
  } catch {
    return PARTNER_THEME_DEFAULT
  }
}

/**
 * Записать cookie-зеркало (только клиент: SSR-тему даёт БД через /api/auth/check).
 */
function writePartnerThemeCookie(mode: PartnerThemeMode) {
  if (!process.client) return
  try {
    useCookie<PartnerThemeMode | null>(PARTNER_THEME_COOKIE, {
      maxAge: PARTNER_THEME_COOKIE_MAX_AGE,
      sameSite: 'lax',
      path: '/'
    }).value = mode
  } catch {
    // Вне Nuxt-контекста — не критично: тема уже применена в state
  }
}

/**
 * Применить класс темы к body.
 *
 * ⚠️ Корневой div кабинета партнёра получает `pc--*` из шаблона layout'а, а body —
 * здесь: в body телепортируются уведомления (UiNotificationsContainer), и класс на
 * body нужен, чтобы в тёмной теме они тоже были тёмными (см. body.pc--dark в
 * app/assets/styles/partner-theme.scss).
 */
function applyPartnerThemeToBody(mode: PartnerThemeMode) {
  if (!process.client) return
  const body = document.body
  if (!body) return
  body.classList.toggle('pc--dark', mode === 'dark')
  body.classList.toggle('pc--light', mode === 'light')
}

/** Открыт ли кабинет партнёра (на body уже висит класс его темы) */
function isPartnerShellActive(): boolean {
  if (!process.client) return false
  return document.body.classList.contains('pc--dark') || document.body.classList.contains('pc--light')
}

export const usePartnerThemeStore = defineStore('partnerTheme', {
  state: () => ({
    // SSR читает cookie → SSR и клиент рендерят одинаковый класс, без мигания;
    // после загрузки настроек с сервера значение перезаписывается темой из БД.
    mode: readPartnerThemeCookie() as PartnerThemeMode
  }),

  getters: {
    isDark: (state) => state.mode === 'dark',
    isLight: (state) => state.mode === 'light'
  },

  actions: {
    /**
     * Применить тему из персональных настроек (БД) без сохранения обратно.
     * Вызывается стором userSettings при загрузке/смене пользователя.
     */
    syncFromSettings(mode: PartnerThemeMode) {
      const next = normalizePartnerTheme(mode)
      this.mode = next
      writePartnerThemeCookie(next)

      // Класс на body трогаем только когда открыт кабинет партнёра
      if (isPartnerShellActive()) {
        applyPartnerThemeToBody(next)
      }
    },

    /**
     * Выбор темы пользователем: применяем локально, обновляем cookie-зеркало
     * и сохраняем в персональные настройки (БД).
     */
    setTheme(mode: PartnerThemeMode) {
      const next = normalizePartnerTheme(mode)
      this.mode = next
      applyPartnerThemeToBody(next)
      writePartnerThemeCookie(next)

      const settingsStore = useUserSettingsStore()
      if (settingsStore.loaded) {
        void settingsStore.patch({ theme: { partner: next } })
      }
    },

    toggleTheme() {
      this.setTheme(togglePartnerTheme(this.mode))
    },

    initTheme() {
      const settingsStore = useUserSettingsStore()

      if (settingsStore.loaded) {
        // Настройки уже пришли с сервера (SSR/гидратация) — берём тему из БД,
        // чтобы не затереть её устаревшим cookie-зеркалом.
        this.mode = normalizePartnerTheme(settingsStore.settings.theme.partner)
      } else {
        // Фолбэк: настройки ещё не загружены — читаем cookie-зеркало
        this.mode = readPartnerThemeCookie()
      }

      applyPartnerThemeToBody(this.mode)
    }
  }
})
