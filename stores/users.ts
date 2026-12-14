// stores/users.ts
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useApi } from '~/composables/useApi'

export interface User {
  id: number
  login: string
  name: string
  role: 'admin' | 'manager' | 'foreman' | 'master' | 'worker' | 'partner'
  telegramId?: number | null
  createdAt?: string
  updatedAt?: string
  // Привязка к профилю партнёра (приходит из API users)
  partnerId?: number | null
  partnerCompanyName?: string | null
  partnerContactPerson?: string | null
}

export const useUsersStore = defineStore('users', () => {
  // ============================================
  // STATE
  // ============================================
  const users = ref<User[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const lastFetch = ref<number | null>(null)

  // Кэш: 5 минут
  const CACHE_TTL = 5 * 60 * 1000

  // ============================================
  // GETTERS
  // ============================================
  const allUsers = computed(() => users.value)

  const getUserById = (id: number) => {
    return computed(() => users.value.find(u => u.id === id) || null)
  }

  const getUsersByRole = (role: string) => {
    return computed(() => users.value.filter(u => u.role === role))
  }

  /**
   * ⚠️ Обычная функция, а не computed: Date.now() не реактивен, поэтому
   * computed с TTL вычислялся один раз и больше не пересчитывался — кэш
   * фактически становился «вечным».
   */
  function isCacheExpired(): boolean {
    if (!lastFetch.value) return true
    return Date.now() - lastFetch.value >= CACHE_TTL
  }

  // ============================================
  // ACTIONS
  // ============================================

  /**
   * Загрузка всех пользователей с кэшированием
   */
  async function fetchUsers(force = false) {
    // Если данные в кэше и не форсируем обновление — возвращаем кэш
    if (!force && !isCacheExpired() && users.value.length > 0) {
      if (import.meta.dev) {
        console.log('[UsersStore] 📦 Используем кэш пользователей')
      }
      return users.value
    }

    loading.value = true
    error.value = null

    try {
      if (import.meta.dev) {
        console.log('[UsersStore] 📥 Загрузка списка пользователей из API...')
      }
      const api = useApi()
      const response = await api.get<{ users: User[] }>('/api/users')

      users.value = response.users || []
      lastFetch.value = Date.now()

      if (import.meta.dev) {
        console.log(`[UsersStore] ✅ Загружено ${users.value.length} пользователей`)
      }
      return users.value
    } catch (err: any) {
      console.error('[UsersStore] ❌ Ошибка загрузки пользователей:', err)
      error.value = err.data?.message || 'Не удалось загрузить список пользователей'
      // Не выбрасываем ошибку, чтобы не ломать UI
      return users.value
    } finally {
      loading.value = false
    }
  }

  /**
   * Загрузка конкретного пользователя по ID
   */
  async function fetchUserById(id: number): Promise<User | null> {
    // Сначала проверяем кэш
    const cached = users.value.find(u => u.id === id)
    if (cached) return cached

    try {
      if (import.meta.dev) {
        console.log(`[UsersStore] 📥 Загрузка пользователя ID: ${id}`)
      }
      const api = useApi()
      const user = await api.get<User>(`/api/users/${id}`)

      // Добавляем в кэш, если ещё нет
      const existingIndex = users.value.findIndex(u => u.id === id)
      if (existingIndex === -1) {
        users.value.push(user)
      } else {
        users.value[existingIndex] = user
      }

      if (import.meta.dev) {
        console.log(`[UsersStore] ✅ Пользователь ${id} загружен`)
      }
      return user
    } catch (err: any) {
      console.error(`[UsersStore] ❌ Ошибка загрузки пользователя ${id}:`, err)
      return null
    }
  }

  /**
   * Получение пользователя с авто-загрузкой если нет в кэше
   */
  async function getUserWithFetch(id: number): Promise<User | null> {
    const cached = users.value.find(u => u.id === id)
    if (cached) return cached
    return await fetchUserById(id)
  }

  /**
   * Обновление данных пользователя в кэше
   */
  function updateUserInCache(user: User) {
    const index = users.value.findIndex(u => u.id === user.id)
    if (index !== -1) {
      users.value[index] = { ...users.value[index], ...user }
    } else {
      users.value.push(user)
    }
    if (import.meta.dev) {
      console.log(`[UsersStore] 🔄 Кэш пользователя ${user.id} обновлён`)
    }
  }

  /**
   * Очистка кэша
   */
  function clearCache() {
    users.value = []
    lastFetch.value = null
    error.value = null
    if (import.meta.dev) {
      console.log('[UsersStore] 🧹 Кэш пользователей очищен')
    }
  }

  /**
   * Инициализация стора (авто-загрузка при первом использовании)
   */
  async function init() {
    if (users.value.length === 0) {
      await fetchUsers()
    }
  }

  // ============================================
  // RETURN
  // ============================================
  return {
    // State
    users,
    loading,
    error,
    lastFetch,

    // Getters
    allUsers,
    getUserById,
    getUsersByRole,

    // Actions
    fetchUsers,
    fetchUserById,
    getUserWithFetch,
    updateUserInCache,
    clearCache,
    init
  }
})
