// stores/settings/theme.ts
/**
 * 🎨 Тема CRM-кабинета (светлая / тёмная).
 *
 * 💾 ХРАНЕНИЕ ВЫБОРА:
 * - источник правды — персональные настройки пользователя в БД (theme.cabinet,
 *   таблица user_settings, см. stores/settings/userSettings.ts);
 * - cookie `theme_mode` — только ЗЕРКАЛО (первый кадр SSR / фолбэк, пока
 *   настройки не загружены).
 *
 * Точки интеграции:
 * - `syncFromSettings()` — применить тему из настроек (БД), без сохранения;
 * - `setTheme()` — выбор пользователя: локально + сохранение в настройках;
 * - `initTheme()` — вызывается лейаутом на onMounted: берёт тему из настроек
 *   (если уже загружены) или из cookie-зеркала и синхронизирует body.
 */
import { defineStore } from 'pinia'
import { useCookie } from 'nuxt/app'
import { useUserSettingsStore } from './userSettings'

export type ThemeMode = 'dark' | 'light'

/** Cookie-зеркало темы (SSR-safe: класс темы совпадает в SSR и на клиенте) */
const THEME_COOKIE = 'theme_mode'
const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 год

function normalizeTheme(value: unknown): ThemeMode {
  return value === 'light' ? 'light' : 'dark'
}

/**
 * Прочитать тему из cookie-зеркала (безопасно для SSR и вне Nuxt-контекста).
 */
function readThemeCookie(): ThemeMode {
  try {
    return normalizeTheme(useCookie<ThemeMode | null>(THEME_COOKIE).value)
  } catch {
    return 'dark'
  }
}

/**
 * Записать cookie-зеркало (только клиент: SSR-тему даёт БД через /api/auth/check).
 */
function writeThemeCookie(mode: ThemeMode) {
  if (!process.client) return
  try {
    useCookie<ThemeMode | null>(THEME_COOKIE, {
      maxAge: THEME_COOKIE_MAX_AGE,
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
    // SSR читает cookie → SSR и клиент рендерят одинаковый класс, без мигания;
    // после загрузки настроек с сервера значение перезаписывается темой из БД.
    mode: readThemeCookie() as ThemeMode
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
    syncFromSettings(mode: ThemeMode) {
      const next = normalizeTheme(mode)
      this.mode = next
      writeThemeCookie(next)

      // Класс на body трогаем только когда открыт кабинет CRM: на публичных
      // страницах и в кабинете партнёра body принадлежит другому интерфейсу.
      if (process.client && document.body.classList.contains('crm')) {
        applyThemeToBody(next)
      }
    },

    /**
     * Выбор темы пользователем: применяем локально, обновляем cookie-зеркало
     * и сохраняем в персональные настройки (БД).
     */
    setTheme(mode: ThemeMode) {
      const next = normalizeTheme(mode)
      this.mode = next
      applyThemeToBody(next)
      writeThemeCookie(next)

      const settingsStore = useUserSettingsStore()
      if (settingsStore.loaded) {
        void settingsStore.patch({ theme: { cabinet: next } })
      }
    },

    toggleTheme() {
      this.setTheme(this.mode === 'dark' ? 'light' : 'dark')
    },

    initTheme() {
      const settingsStore = useUserSettingsStore()

      if (settingsStore.loaded) {
        // Настройки уже пришли с сервера (SSR/гидратация) — берём тему из БД,
        // чтобы не затереть её устаревшим cookie-зеркалом.
        this.mode = normalizeTheme(settingsStore.settings.theme.cabinet)
      } else {
        // Фолбэк: настройки ещё не загружены — читаем cookie-зеркало
        this.mode = readThemeCookie()
      }

      applyThemeToBody(this.mode)
    }
  }
})
