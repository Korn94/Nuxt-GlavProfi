// stores/auth/index.ts
/**
 * 🔐 Auth Store — управление авторизацией и правами пользователя
 *
 * Архитектура:
 * - Хранит токен, пользователя и права (pages)
 * - Cookie содержит ТОЛЬКО JWT (без userId/role)
 * - Права получаем либо в login-ответе, либо отдельным запросом (init)
 *
 * Модель прав (без canView):
 * - Раздел виден в меню, если есть хотя бы одно действие (create/edit/delete/special)
 * - View-only страницы (dashboard, online, test) видимы по факту наличия в pages
 * - Видимость вычисляется в usePermissions composable, не в store
 *
 * Обратная совместимость:
 * - Парсер cookie поддерживает старый JSON-формат {token, userId, role}
 * - Постепенно все cookie перейдут на plain JWT
 */

import { defineStore } from 'pinia'
import { useCookie, useRouter } from 'nuxt/app'
import { nextTick } from 'vue'
import { useNotifications } from '~/composables/useNotifications'
import { useApi } from '~/composables/useApi'
import { clearCurrentUser } from '~/composables/useCurrentUser'
import { resetSessionStores } from '~/utils/resetStores'
import { useUserSettingsStore } from 'stores/settings/userSettings'
import type { User } from '~/types'

import { ROLE_LEVELS, type Role } from 'shared/constants/roles'
import type { PageSlug } from 'shared/constants/permissions'
import type { PagePermissions, UserPermissionsResponse } from 'shared/types/permissions'
import type { UserSettings } from 'shared/types/userSettings'

// ============================================
// ИНТЕРФЕЙСЫ
// ============================================

interface AuthState {
  token: string | null
  user: User | null
  sessionId: string | null
  isAuthenticated: boolean
  isChecking: boolean
  error: string | null
  /** Права пользователя: Record<PageSlug, PagePermissions> (с canView для Read-Only) */
  pages: Record<PageSlug, PagePermissions> | null
  roleLevel: number | null
  /** Флаг: первичная инициализация уже выполнена */
  initialized: boolean
  /** Активен ли режим «просмотр от имени пользователя» (read-only) */
  isImpersonating: boolean
  /** Реальный администратор, запустивший просмотр */
  impersonator: ImpersonatorInfo | null
}

interface ImpersonatorInfo {
  id: number
  name: string
  login: string
  role: string
}

/**
 * Ответ сервера на POST /api/auth/impersonate
 */
interface ImpersonateResponse {
  viewToken: string
  user: User
  permissions: UserPermissionsResponse
  impersonatedBy: ImpersonatorInfo
  /** ⚙️ Персональные настройки целевого пользователя (тема, уведомления) */
  settings?: UserSettings
  settingsSaved?: boolean
}

/**
 * Ответ сервера на /api/auth/login и /api/auth/telegram
 *
 * `permissions` — опциональное поле. Если сервер его возвращает —
 * используем сразу (нет race condition). Если нет — fallback на отдельный запрос.
 */
interface AuthResponse {
  token: string
  user: User
  sessionId: string
  permissions?: UserPermissionsResponse
  /** ⚙️ Персональные настройки (тема, уведомления) — применяются сразу после входа */
  settings?: UserSettings
  settingsSaved?: boolean
}

/**
 * Ответ сервера на GET /api/auth/check
 *
 * ⚡ `permissions` отдаётся вместе с пользователем, чтобы `init()` делал один
 * запрос вместо двух (/api/auth/check + /api/permissions). Поле опционально:
 * если на сервере выборка прав упала, он вернёт ответ без него — тогда клиент
 * делает fallback-запрос к /api/permissions.
 */
interface AuthCheckResponse {
  user: User
  impersonating?: boolean
  impersonator?: ImpersonatorInfo | null
  permissions?: UserPermissionsResponse
  /** ⚙️ Персональные настройки (тема, уведомления) — для SSR/гидратации без мигания темы */
  settings?: UserSettings
  settingsSaved?: boolean
}

// ============================================
// ХЕЛПЕРЫ РАБОТЫ С COOKIE
// ============================================

/**
 * Извлечь JWT из cookie.
 * Поддерживает два формата:
 * - Новый: plain строка JWT
 * - Старый (обратная совместимость): JSON { token, userId, role }
 */
function extractTokenFromCookie(raw: string | null | undefined): string | null {
  if (!raw) return null

  // Если это похоже на JSON — пробуем распарсить (старый формат)
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw)
      return parsed.token || null
    } catch {
      return null
    }
  }

  // Новый формат: plain JWT. Валидируем минимальную длину.
  return raw.length > 20 ? raw : null
}

const AUTH_TOKEN_COOKIE = 'auth_token'

/**
 * Прочитать сырое значение cookie с токеном.
 *
 * Сначала пробуем Nuxt-контекст (useCookie), а если его нет (например, экшн
 * вызван вне setup/плагина) — читаем document.cookie на клиенте.
 */
function readRawAuthCookie(): string | null {
  try {
    return useCookie<string | null>(AUTH_TOKEN_COOKIE).value ?? null
  } catch {
    // Вне Nuxt-контекста — fallback ниже (только клиент)
  }

  if (!process.client) return null

  const prefix = `${AUTH_TOKEN_COOKIE}=`
  const entry = document.cookie
    .split('; ')
    .find(row => row.startsWith(prefix))

  if (!entry) return null

  const raw = entry.slice(prefix.length)
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

/**
 * Извлечь JWT текущей сессии из cookie (с учётом старого JSON-формата).
 */
function readTokenFromCookie(): string | null {
  return extractTokenFromCookie(readRawAuthCookie())
}

// ============================================
// STORE
// ============================================

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    token: null,
    user: null,
    sessionId: null,
    isAuthenticated: false,
    isChecking: true,
    error: null,
    pages: null,
    roleLevel: null,
    initialized: false,
    isImpersonating: false,
    impersonator: null,
  }),

  getters: {
    // ============================================
    // БАЗОВЫЕ GETTERS
    // ============================================

    getToken: (state) => state.token,
    getUser: (state) => state.user,
    getIsAuthenticated: (state) => state.isAuthenticated,
    getIsChecking: (state) => state.isChecking,
    getError: (state) => state.error,

    /**
     * Текущая роль пользователя (типобезопасно)
     */
    currentRole(): Role | null {
      return (this.user?.role as Role) ?? null
    },

    /**
     * Права на конкретную страницу (shortcut)
     */
    getPagePermissions() {
      return (page: PageSlug): PagePermissions | null => {
        return this.pages?.[page] ?? null
      }
    },

    /**
     * Есть ли страница в правах (означает что она видима)
     *
     * В новой модели (без canView) страница есть в pages только если она видима.
     * Серверный getAllUserPermissions() уже отфильтровал невидимые.
     */
    hasPage() {
      return (page: PageSlug): boolean => {
        return !!this.pages && page in this.pages
      }
    },
  },

  actions: {
    // ============================================
    // ИНИЦИАЛИЗАЦИЯ (SSR / гидратация / F5)
    // ============================================

    /**
     * Инициализация сессии при загрузке приложения.
     *
     * ⚡ Один запрос: `/api/auth/check` отдаёт и пользователя, и права
     * (`permissions`). Fallback на отдельный `/api/permissions` — только если
     * сервер поле не вернул (например, сбой выборки прав не должен ронять проверку
     * сессии). Это экономит один запрос и один DB-цикл на каждом SSR-рендере
     * кабинета и на F5.
     *
     * Race condition был в login() — там мы его убрали.
     */
    async init(force = false): Promise<void> {
      try {
        // Guard: если уже загружено — не делаем повторных запросов
        if (!force && this.user && this.pages && !this.isChecking) {
          return
        }

        // 🔑 Восстановление токена из cookie.
        // На публичных страницах auth-стор на SSR не создаётся, поэтому его
        // состояния нет в payload и hydrate() на клиенте не вызывается — без
        // этого SPA-переход с публичной страницы в /cabinet уводил на /login.
        if (!this.token) {
          this.token = readTokenFromCookie()
        }

        this.isChecking = true
        this.error = null

        if (!this.token) {
          this.resetState()
          return
        }

        const api = useApi()
        const checkRes = await api.get<AuthCheckResponse>('/api/auth/check')

        // ⚡ Права уже в ответе check; отдельный запрос — только как fallback
        const permsRes = checkRes.permissions
          ?? await api.get<UserPermissionsResponse>('/api/permissions')

        this.user = checkRes.user
        this.pages = permsRes.pages as Record<PageSlug, PagePermissions>
        this.roleLevel = permsRes.level
        this.isImpersonating = !!checkRes.impersonating
        this.impersonator = checkRes.impersonator || null
        this.isAuthenticated = true
        this.initialized = true

        // ⚙️ Персональные настройки (тема, уведомления, ...) — применяем сразу,
        // чтобы SSR/гидратация отрисовали тему из БД без мигания.
        this.applySettingsFromAuth(checkRes.settings, checkRes.settingsSaved)
      } catch (error) {
        console.error('[AuthStore] Ошибка проверки авторизации:', error)
        this.resetState()
        if (process.client) {
          const { navigateTo } = await import('#app')
          navigateTo('/login')
        }
      } finally {
        if (process.client) {
          // Ждём следующий тик — чтобы layout не мигнул спиннером при смене state
          nextTick(() => {
            this.isChecking = false
          })
        } else {
          this.isChecking = false
        }
      }
    },

    /**
     * Применить персональные настройки из ответа auth-эндпоинта
     * (/api/auth/check, /api/auth/login, /api/auth/impersonate).
     *
     * Если сервер не смог их отдать (settings === undefined) — на клиенте
     * пробуем отдельный GET /api/settings; на SSR лишний запрос не делаем
     * (тема возьмётся из cookie-зеркала, см. stores/settings/theme.ts).
     */
    applySettingsFromAuth(settings?: UserSettings, settingsSaved?: boolean): void {
      try {
        const settingsStore = useUserSettingsStore()
        if (settings) {
          settingsStore.applyFromServer(settings, settingsSaved === true)
          return
        }
        if (process.client) {
          void settingsStore.load()
        }
      } catch (error) {
        console.error('[AuthStore] Не удалось применить персональные настройки:', error)
      }
    },

    // ============================================
    // ЛОГИН
    // ============================================

    /**
     * Аутентификация пользователя (логин или Telegram).
     *
     * Улучшения:
     * - Cookie хранит ТОЛЬКО JWT (без JSON-обёртки)
     * - Permissions берутся из login-ответа (нет race condition)
     * - Fallback: если сервер не вернул permissions — запрашиваем отдельно
     */
    async login(credentials: { login: string; password: string } | { telegramData: any }) {
      const notifications = useNotifications()

      try {
        this.error = null
        this.isChecking = true

        const api = useApi()
        let response: AuthResponse

        if ('telegramData' in credentials) {
          response = await api.post<AuthResponse>('/api/auth/telegram', credentials.telegramData)
        } else {
          response = await api.post<AuthResponse>('/api/auth/login', credentials)
        }

        // ✅ Сохраняем ТОЛЬКО JWT в cookie (без JSON-обёртки)
        const tokenCookie = useCookie('auth_token', {
          maxAge: 60 * 60 * 24 * 7,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
        })
        tokenCookie.value = response.token

        const sessionIdCookie = useCookie('session_id', {
          maxAge: 60 * 60 * 24 * 7,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
        })
        sessionIdCookie.value = response.sessionId

        // Обновляем state
        this.token = response.token
        this.user = response.user
        this.isAuthenticated = true
        this.sessionId = response.sessionId

        // ✅ Permissions из login-ответа (если сервер их вернул)
        // ⚠️ Новая модель (без canView) — в pages только видимые страницы
        if (response.permissions) {
          this.pages = response.permissions.pages as Record<PageSlug, PagePermissions>
          this.roleLevel = response.permissions.level
        } else {
          // Fallback: сервер ещё не обновлён — запрашиваем отдельно
          try {
            const permsRes = await api.get<UserPermissionsResponse>('/api/permissions')
            this.pages = permsRes.pages as Record<PageSlug, PagePermissions>
            this.roleLevel = permsRes.level
          } catch (permError) {
            console.warn('[AuthStore] Не удалось загрузить права после логина:', permError)
            this.pages = null
            this.roleLevel = null
          }
        }

        this.initialized = true

        // Сбрасываем кэш useCurrentUser
        clearCurrentUser()

        // 🔄 Чистим данные предыдущей сессии и возможный режим просмотра
        useCookie('view_token').value = null
        resetSessionStores()

        // ⚙️ Персональные настройки нового пользователя (тема, уведомления)
        this.applySettingsFromAuth(response.settings, response.settingsSaved)

        notifications.success(`Добро пожаловать, ${response.user.name}!`)

        if (process.client) {
          await this.connectSocket(response.token)
        }

        const router = useRouter()
        router.push('/cabinet')

        return response
      } catch (error: any) {
        console.error('[AuthStore] Ошибка входа:', error)
        let errorMessage = 'Ошибка авторизации'
        if (error.data?.message) errorMessage = error.data.message
        else if (error.message) errorMessage = error.message
        this.error = errorMessage
        notifications.error(errorMessage, 'Ошибка входа')
        throw error
      } finally {
        this.isChecking = false
      }
    },

    // ============================================
    // 🎭 ИМПЕРСОНАЦИЯ («просмотр от имени пользователя», read-only)
    // ============================================

    /**
     * Начать просмотр кабинета от имени другого пользователя.
     *
     * ВАЖНО: `auth_token` (и сокет) НЕ трогаем — онлайн и сессии целевого
     * пользователя не затрагиваются. Токен просмотра живёт в отдельной cookie.
     */
    async impersonate(userId: number): Promise<void> {
      const notifications = useNotifications()

      try {
        const api = useApi()
        const response = await api.post<ImpersonateResponse>('/api/auth/impersonate', { userId })

        // Токен просмотра — в отдельную cookie (короткоживущую)
        const viewTokenCookie = useCookie('view_token', {
          maxAge: 60 * 60, // 1 час
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
        })
        viewTokenCookie.value = response.viewToken

        // Переключаем интерфейс «как у пользователя»
        this.user = response.user
        this.pages = response.permissions.pages as Record<PageSlug, PagePermissions>
        this.roleLevel = response.permissions.level
        this.isImpersonating = true
        this.impersonator = response.impersonatedBy

        // Сбрасываем кэш «текущего пользователя» (иначе шапка покажет админа)
        clearCurrentUser()

        // 🧹 Данные других разделов относились к админу — сбрасываем,
        // чтобы кабинет открывался с данными просматриваемого пользователя
        resetSessionStores()

        // ⚙️ Настройки целевого пользователя (тема/уведомления) — «как у него»
        this.applySettingsFromAuth(response.settings, response.settingsSaved)

        notifications.info(
          `Просмотр: ${response.user.name} (только чтение)`,
          'Режим просмотра'
        )

        if (process.client) {
          const router = useRouter()
          router.push('/cabinet')
        }
      } catch (error: any) {
        console.error('[AuthStore] Ошибка начала просмотра:', error)
        const msg = error?.data?.message || error?.statusMessage || 'Не удалось начать просмотр'
        notifications.error(msg, 'Ошибка просмотра')
        throw error
      }
    },

    /**
     * Выйти из режима «просмотр от имени пользователя» и вернуться в свой аккаунт.
     */
    async exitImpersonation(): Promise<void> {
      const notifications = useNotifications()

      try {
        // Публичный эндпоинт — просто подтверждение выхода из режима
        await $fetch('/api/auth/impersonate/exit', {
          method: 'POST',
          credentials: 'include',
        }).catch(() => {})

        // Удаляем токен просмотра
        useCookie('view_token').value = null

        // Перезагружаем реальные user + права (уже как админ).
        // ⚠️ resetSessionStores() — ДО init(true): иначе сброс сторов сотрёт
        // только что применённые персональные настройки админа.
        this.isImpersonating = false
        this.impersonator = null
        resetSessionStores()
        await this.init(true)
        clearCurrentUser()

        notifications.success('Вы вернулись в свой аккаунт')
      } catch (error) {
        console.error('[AuthStore] Ошибка выхода из режима просмотра:', error)
        // На всякий случай всё равно сбрасываем cookie и переинициализируемся
        useCookie('view_token').value = null
        this.isImpersonating = false
        this.impersonator = null
        resetSessionStores()
        await this.init(true)
      }
    },

    // ============================================
    // СОКЕТ
    // ============================================

    /**
     * Подключение к сокету после успешной авторизации
     */
    async connectSocket(token: string) {
      if (!process.client) return
      try {
        // ⚡ Порядок критичен: подписки стора навешиваются ДО `connect()`, иначе
        // первое событие `connect` / `session:initialized` стор не увидит —
        // `isConnected` остался бы false, cookie `session_id` не появилась бы,
        // и трекер активности (app/composables/useActivityTracker.ts) не стартовал.
        // Стор сокета импортируем динамически: `stores/socket` статически
        // импортирует `stores/auth`, статический импорт здесь дал бы цикл.
        const { useSocketStore } = await import('stores/socket')
        await useSocketStore().ensureEventHandlers()

        const { socketService } = await import('services/socket.service')
        socketService.init()
        socketService.connect(token)
      } catch (error) {
        console.error('[AuthStore] ❌ Ошибка подключения сокета:', error)
      }
    },

    // ============================================
    // ВЫХОД
    // ============================================

    /**
     * Выход из системы.
     * Очищает cookie, отключает сокет, сбрасывает state.
     */
    async logout() {
      const notifications = useNotifications()

      try {
        const tokenCookie = useCookie('auth_token')
        const sessionIdCookie = useCookie('session_id')

        // Сообщаем серверу о выходе
        if (tokenCookie.value) {
          await $fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'include',
          }).catch(() => {})
        }

        // Отключаем сокет
        if (process.client) {
          try {
            const { socketService } = await import('services/socket.service')
            socketService.disconnect()
          } catch (e) {
            console.error('[AuthStore] Ошибка отключения сокета:', e)
          }
        }

        // Очищаем cookie (просто null, без JSON)
        tokenCookie.value = null
        sessionIdCookie.value = null

        clearCurrentUser()

        // 🧹 Чистим данные сессии в остальных сторах и возможный режим просмотра
        useCookie('view_token').value = null
        resetSessionStores()

        this.resetState()

        notifications.info('Вы вышли из системы')

        const router = useRouter()
        router.push('/login')
      } catch (error) {
        console.error('[AuthStore] Ошибка при выходе:', error)
        notifications.error('Ошибка при выходе из системы')
        useCookie('auth_token').value = null
        useCookie('session_id').value = null
        useCookie('view_token').value = null
        resetSessionStores()
        this.resetState()
        useRouter().push('/login')
      }
    },

    // ============================================
    // 🆕 ПРИНУДИТЕЛЬНЫЙ ВЫХОД (от сервера через сокет)
    // ============================================

    /**
     * Принудительный выход: сервер потребовал перелогиниться.
     *
     * Используется когда:
     * - Админ отозвал права на критические страницы (dashboard/objects/works)
     * - Роль пользователя была сброшена к дефолтам
     * - Права роли были существенно изменены (копирование/сброс)
     *
     * В отличие от logout() — НЕ уведомляет сервер (он сам инициировал)
     * и НЕ отключает сокет (соединение уже разорвано сервером).
     *
     * @param reason — причина отключения (показывается пользователю)
     */
    async forceLogout(reason?: string) {
      const notifications = useNotifications()

      console.warn(
        `[AuthStore] ⚠️ Принудительный выход: ${reason || 'причина не указана'}`
      )

      // Показываем уведомление с причиной
      if (reason) {
        notifications.warning(reason, 'Сессия завершена')
      } else {
        notifications.warning(
          'Ваши права доступа были изменены. Необходимо войти заново.',
          'Сессия завершена'
        )
      }

      // Очищаем cookie (сервер уже знает о разрыве)
      useCookie('auth_token').value = null
      useCookie('session_id').value = null
      useCookie('view_token').value = null

      clearCurrentUser()
      resetSessionStores()
      this.resetState()

      // Перенаправляем на логин
      if (process.client) {
        const router = useRouter()
        router.push('/login')
      }
    },

    // ============================================
    // 🆕 ПЕРЕЗАГРУЗКА ПРАВ (без полного reinit)
    // ============================================

    /**
     * Перезагрузить только права доступа (без повторной проверки авторизации).
     *
     * Используется когда:
     * - Другой админ изменил права текущей роли
     * - Текущему пользователю добавили/убрали override
     * - Получено сокет-событие 'permissions:changed'
     *
     * При ошибке — разлогиниваем (возможно, отозвали доступ полностью).
     */
    async reloadPermissions(): Promise<boolean> {
      // Токен мог не попасть в стор (например, стор создан на публичной
      // странице из socket-обработчика) — пробуем восстановить из cookie.
      if (!this.token) {
        this.token = readTokenFromCookie()
      }
      if (!this.token) return false

      try {
        const api = useApi()
        const permsRes = await api.get<UserPermissionsResponse>('/api/permissions')

        this.pages = permsRes.pages as Record<PageSlug, PagePermissions>
        this.roleLevel = permsRes.level

        if (import.meta.dev) {
          console.log('[AuthStore] 🔄 Права перезагружены')
        }
        return true
      } catch (error) {
        console.error('[AuthStore] Ошибка перезагрузки прав:', error)
        // При ошибке — разлогиниваем (возможно, отозвали доступ)
        await this.forceLogout('Не удалось загрузить права доступа. Сессия завершена.')
        return false
      }
    },

    // ============================================
    // СБРОС СОСТОЯНИЯ
    // ============================================

    resetState() {
      this.token = null
      this.user = null
      this.sessionId = null
      this.isAuthenticated = false
      this.isChecking = false
      this.error = null
      this.pages = null
      this.roleLevel = null
      this.initialized = false
      this.isImpersonating = false
      this.impersonator = null
    },
  },

  // ============================================
  // ГИДРАТАЦИЯ (SSR → Client)
  // ============================================

  /**
   * Синхронизация с cookie при гидратации.
   * Поддерживает новый (plain JWT) и старый (JSON) форматы cookie.
   */
  hydrate(state: AuthState) {
    const token = readTokenFromCookie()

    if (!token) {
      state.token = null
      state.user = null
      state.sessionId = null
      state.isAuthenticated = false
      state.isChecking = false // ✅ НЕТ токена = нечего проверять
      state.error = null
      state.pages = null
      state.roleLevel = null
      state.initialized = false
      state.isImpersonating = false
      state.impersonator = null
      return
    }

    state.token = token
    state.isAuthenticated = true
    state.isChecking = true // Токен есть → нужна проверка через init()
  },
})
