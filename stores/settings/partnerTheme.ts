// stores/settings/partnerTheme.ts
// Тема кабинета партнёра (/cabinet/partner): светлая (как было) / тёмная (как в админке).
//
// 💾 ХРАНЕНИЕ ВЫБОРА (сейчас): cookie `partner_theme_mode`.
//    • SSR-safe: значение читается в state → класс темы на корне лейаута совпадает
//      в SSR и на клиенте, мигания при загрузке нет;
//    • отдельная от админской `theme_mode` (stores/settings/theme.ts) — у партнёра
//      дефолт светлая, у админки тёмная.
// 🔜 ПОТОМ: появится таблица настроек всех пользователей. Точки интеграции —
//    `readPartnerThemeCookie()` (чтение) и `setTheme()` (запись): их достаточно
//    заменить на чтение/запись через API настроек. Лейаут и компоненты кабинета
//    партнёра работают только с `mode`/`isDark`/`toggleTheme` — их трогать не нужно.
import { defineStore } from 'pinia'
import { useCookie } from 'nuxt/app'
import {
  PARTNER_THEME_COOKIE,
  PARTNER_THEME_DEFAULT,
  normalizePartnerTheme,
  togglePartnerTheme,
  type PartnerThemeMode,
} from '~/utils/partnerTheme'

/** Срок жизни cookie с выбором темы — 1 год */
const PARTNER_THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/**
 * Прочитать тему из cookie (безопасно для SSR и вне Nuxt-контекста).
 */
function readPartnerThemeCookie(): PartnerThemeMode {
  try {
    return normalizePartnerTheme(useCookie<PartnerThemeMode | null>(PARTNER_THEME_COOKIE).value)
  } catch {
    return PARTNER_THEME_DEFAULT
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

export const usePartnerThemeStore = defineStore('partnerTheme', {
  state: () => ({
    // SSR читает cookie → SSR и клиент рендерят одинаковый класс, без мигания
    mode: readPartnerThemeCookie() as PartnerThemeMode
  }),

  getters: {
    isDark: (state) => state.mode === 'dark',
    isLight: (state) => state.mode === 'light'
  },

  actions: {
    /**
     * Сохранить выбор темы.
     *
     * 💾 Сейчас — cookie (клиентский кэш, доступен и на SSR).
     * 🔜 При появлении таблицы настроек пользователей заменить запись cookie
     * на вызов API (и, при желании, оставить cookie зеркалом для SSR, чтобы
     * не было мигания темы до ответа сервера).
     */
    setTheme(mode: PartnerThemeMode) {
      const next = normalizePartnerTheme(mode)
      this.mode = next
      applyPartnerThemeToBody(next)

      try {
        useCookie<PartnerThemeMode | null>(PARTNER_THEME_COOKIE, {
          maxAge: PARTNER_THEME_COOKIE_MAX_AGE,
          sameSite: 'lax',
          path: '/'
        }).value = next
      } catch {
        // Вне Nuxt-контекста — тема просто не сохранится до следующего визита
      }
    },

    toggleTheme() {
      this.setTheme(togglePartnerTheme(this.mode))
    },

    initTheme() {
      // Подхватываем тему из cookie (актуально после гидратации/перезагрузки)
      // и синхронизируем класс на body.
      this.mode = readPartnerThemeCookie()
      applyPartnerThemeToBody(this.mode)
    }
  }
})
