// stores/settings/theme.ts
import { defineStore } from 'pinia'
import { useCookie } from 'nuxt/app'

export type ThemeMode = 'dark' | 'light'

/** Cookie с выбранной темой (SSR-safe: класс темы совпадает в SSR и на клиенте) */
const THEME_COOKIE = 'theme_mode'
const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 год

function normalizeTheme(value: unknown): ThemeMode {
  return value === 'light' ? 'light' : 'dark'
}

/**
 * Прочитать тему из cookie (безопасно для SSR и вне Nuxt-контекста).
 */
function readThemeCookie(): ThemeMode {
  try {
    return normalizeTheme(useCookie<ThemeMode | null>(THEME_COOKIE).value)
  } catch {
    return 'dark'
  }
}

/**
 * Применить класс темы к body.
 *
 * ⚠️ Корневой div кабинета получает `crm--*` из шаблона layout'а, а body —
 * здесь: в body телепортируются модалки и контейнер уведомлений, и без класса
 * на body они не видели бы CSS-переменные выбранной темы.
 */
function applyThemeToBody(mode: ThemeMode) {
  if (!process.client) return
  const body = document.body
  if (!body) return
  body.classList.toggle('crm--dark', mode === 'dark')
  body.classList.toggle('crm--light', mode === 'light')
}

export const useThemeStore = defineStore('theme', {
  state: () => ({
    // SSR читает cookie → SSR и клиент рендерят одинаковый класс, без мигания
    mode: readThemeCookie() as ThemeMode
  }),

  getters: {
    isDark: (state) => state.mode === 'dark',
    isLight: (state) => state.mode === 'light'
  },

  actions: {
    setTheme(mode: ThemeMode) {
      const next = normalizeTheme(mode)
      this.mode = next
      applyThemeToBody(next)

      // Сохраняем выбор между визитами (cookie доступна и на SSR)
      try {
        useCookie<ThemeMode | null>(THEME_COOKIE, {
          maxAge: THEME_COOKIE_MAX_AGE,
          sameSite: 'lax',
          path: '/'
        }).value = next
      } catch {
        // Вне Nuxt-контекста — тема просто не сохранится до следующего визита
      }
    },

    toggleTheme() {
      this.setTheme(this.mode === 'dark' ? 'light' : 'dark')
    },

    initTheme() {
      // Подхватываем тему из cookie (актуально после гидратации/перезагрузки)
      // и синхронизируем класс на body.
      this.mode = readThemeCookie()
      applyThemeToBody(this.mode)
    }
  }
})
