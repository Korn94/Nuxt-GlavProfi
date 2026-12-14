// app/composables/usePriceStores.ts
/**
 * 🎯 Оркестратор Pinia-сторов раздела прайс-листа.
 *
 * Единая точка инициализации для страницы [category].vue:
 * - Создаёт все 3 Pinia-стора (UI, Data, Edit)
 * - Загружает данные через useAsyncData (в правильном месте для Nuxt Suspense)
 * - Передаёт данные в DataStore через setData()
 * - Регистрирует ВСЕ cleanup-хуки:
 *   • onBeforeRouteLeave — предупреждение при несохранённых изменениях
 *   • beforeunload — защита от закрытия вкладки
 *   • onUnmounted — полный сброс всех сторов (размонтирование)
 *
 * Итог: страница [category].vue превращается в "тонкий" компонент
 * без знаний о внутренностях Pinia или lifecycle-хуках.
 */
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, onBeforeRouteLeave } from 'vue-router'
import { useAsyncData, createError } from 'nuxt/app'
import { useAuthStore } from 'stores/auth'
import { usePriceUIStore } from 'stores/price/usePriceUIStore'
import { usePriceDataStore } from 'stores/price/usePriceDataStore'
import { usePriceEditStore } from 'stores/price/usePriceEditStore'
import { useCurrentUser } from '~/composables/useCurrentUser'
import { stripPricePayload } from '~/utils/pricePayload'
import { maxPriceTreeUpdatedAt } from 'shared/utils/priceDates'
import type { ApiPriceListResponse, PricePage } from 'stores/price/types'

export function usePriceStores() {
  const route = useRoute()
  const authStore = useAuthStore()
  const uiStore = usePriceUIStore()
  const dataStore = usePriceDataStore()
  const editStore = usePriceEditStore()

  const currentSlug = computed<string>(() => {
    const param = route.params.category
    return (Array.isArray(param) ? param[0] : param) || ''
  })

  if (currentSlug.value.includes('.')) {
    throw createError({ statusCode: 404, message: 'Страница не найдена' })
  }

  let isComponentMounted = true

  // ========================================
  // 🧑 ПОЛУЧЕНИЕ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ
  // ========================================
  const { data: currentUserData } = useCurrentUser()

  // ========================================
  // 🔐 ВСПОМОГАТЕЛЬНАЯ ФУНКЦИЯ: определение роли
  // ========================================
  /**
   * 🆕 Берёт роль с приоритетом:
   * 1. authStore.user.role (гидратируется синхронно из куки — доступно сразу!)
   * 2. currentUserData.value.user.role (если /api/me уже завершился)
   *
   * Это решает проблему гонки состояний при SSR.
   */
  const getUserRole = (): string | undefined => {
    return authStore.user?.role ?? currentUserData.value?.user?.role
  }

  const isRoleAdmin = (role?: string): boolean => {
    return role === 'admin' || role === 'manager'
  }

  // ========================================
  // 📥 ЗАГРУЗКА ДАННЫХ ПРАЙСА
  // ========================================
  const {
    data: pricePayload,
    // ⚠️ `refresh` из useAsyncData НЕ отдаётся в стор: перезагрузка списка после
    // мутации вернула бы ДОмутационные данные из SWR-кэша
    // (defineCachedEventHandler, maxAge: 300, swr: true в
    // server/api/price/list/[slug].get.ts). Реальный id созданной записи
    // стор берёт из ответа POST — см. commitCreatedId в usePriceDataStore.ts.
    // Наружу хэндл оставлен для ручного повтора (например, кнопка «Обновить»
    // в состоянии ошибки), но в автоматических сценариях его использовать нельзя.
    refresh: refreshData,
    error: priceError,
    pending: pricePending,
  } = useAsyncData(
    `price-${String(route.params.category)}`,
    async () => {
      const slug = String(route.params.category)
      if (!slug || slug.includes('.')) {
        return { priceData: null, isAdminUser: false }
      }

      const headers: Record<string, string> = {}
      if (authStore.token) {
        headers.Authorization = `Bearer ${authStore.token}`
      }

      // 🆕 Используем умный геттер роли (authStore → useCurrentUser)
      const role = getUserRole()
      const isAdminUser = isRoleAdmin(role)

      // Диагностика SSR/авторизации. console.debug — чтобы не шуметь в
      // в терминале на каждом серверном запросе (включается фильтром Verbose).
      console.debug(
        `🔐 useAsyncData [price-${slug}]: роль="${role}", isAdminUser=${isAdminUser}, токен=${authStore.token ? '✅' : '❌'}`
      )

      let priceData: ApiPriceListResponse | null = null
      try {
        priceData = await $fetch<ApiPriceListResponse>(
          `/api/price/list/${slug}`,
          { headers },
        )
      } catch (err) {
        // Кратковременный сбой источника не должен ронять страницу в HTTP 500.
        // Страница отрендерится с пустым прайсом (200), данные догрузятся на клиенте.
        console.error(`[usePriceStores] Не удалось загрузить прайс [${slug}]:`, err)
      }

      return { priceData, isAdminUser }
    },
    {
      server: true,
      lazy: false,
      default: () => ({ isAdminUser: false }),
      dedupe: 'defer',
      transform: (payload) => {
        // ⚠️ В payload уходит ТОЛЬКО флаг роли. Дерево прайса в нём больше не
        // дублируется: стор `price-data` и так сериализуется в `__NUXT_DATA__`
        // плагином @pinia/nuxt (хук `app:rendered`), а вторая копия из
        // `useAsyncData` стоила ~96 КБ несжатого JSON на «Отделочных работах»
        // (замер по боевому ответу API).
        //
        // 🪶 Максимум `updatedAt` по дереву считаем ДО `stripPricePayload`:
        // сами даты узлов вырезаются (447 дат — ~18 КБ), а бейджу «Обновлено»
        // и `dateModified` в JSON-LD нужен именно максимум. Скаляр живёт в
        // состоянии `price-data` и гидратируется вместе с деревом. Правило то же,
        // что у `scripts/check-price-ssr.mjs` и sitemap (shared/utils/priceDates.ts).
        const treeUpdatedAt = maxPriceTreeUpdatedAt(payload.priceData?.categories)

        dataStore.setData({
          priceData: stripPricePayload(payload.priceData),
          isAdminUser: payload.isAdminUser,
          treeUpdatedAt,
        })

        return { isAdminUser: payload.isAdminUser }
      },
    },
  )

  // ========================================
  // ⏳ ИНДИКАТОР ЗАГРУЗКИ (спиннер)
  // ========================================
  // Связываем `pending` из useAsyncData с флагом isLoading в DataStore.
  // Именно этот флаг UI использует, чтобы показать спиннер вместо пустого
  // состояния «Ничего не найдено» во время реальной загрузки данных с БД.
  //
  // ⚠️ Тонкости SSR (иначе — Vue Hydration node mismatch):
  // 1. На сервере useAsyncData (lazy: false) дожидается данных через
  //    onServerPrefetch ДО рендера, поэтому спиннер там не нужен вовсе.
  // 2. Вотчер с дефолтным flush: 'pre' в SSR не успевает отработать до рендера:
  //    флаг остаётся true, сервер отдаёт спиннер, а клиент при гидратации
  //    сразу выставляет false и рендерит контент → разметка расходится.
  //    Поэтому на клиенте — flush: 'sync', на сервере — сразу false.
  if (import.meta.client) {
    watch(
      pricePending,
      (val) => dataStore.setLoading(val),
      { immediate: true, flush: 'sync' },
    )
  } else {
    dataStore.setLoading(false)
  }

  // ========================================
  // 🔄 АВТООБНОВЛЕНИЕ ПРИ ЗАВЕРШЕНИИ АВТОРИЗАЦИИ
  // ========================================
  /**
   * 🆕 КРИТИЧЕСКИ ВАЖНО!
   *
   * Когда authStore.init() завершится (загрузит user из /api/auth/check),
   * мы пересчитываем isAdmin и обновляем dataStore.
   *
   * Это нужно потому что при первом SSR-рендере:
   * - authStore.user.role берётся из куки (быстро, но без полной проверки)
   * - useCurrentUser делает запрос к /api/me (медленнее)
   * - init() в authStore делает /api/auth/check (самый надёжный источник)
   *
   * Любой из этих источников может "дозагрузить" правильную роль,
   * и мы должны это отразить в UI.
   */
  watch(
    () => authStore.user?.role,
    (newRole, oldRole) => {
      if (newRole && newRole !== oldRole) {
        const isAdminUser = isRoleAdmin(newRole)
        // Диагностика — только в dev: на проде это лог на каждый SSR-запрос.
        if (import.meta.dev) {
          console.log(
            `🔄 authStore.user.role обновился: "${oldRole}" → "${newRole}", isAdmin=${isAdminUser}`
          )
        }

        // Обновляем флаг в dataStore напрямую.
        // ⚠️ Именно setIsAdmin, а не setData: дерево прайса больше не дублируется
        // в payload useAsyncData, и setData без priceData очистил бы works.
        dataStore.setIsAdmin(isAdminUser)
      }
    },
    { immediate: false } // Не запускаем сразу — ждём реального изменения
  )

  // Дополнительный watch на currentUserData (для полноты картины)
  watch(
    () => currentUserData.value?.user?.role,
    (newRole) => {
      // Только если authStore ещё не дал роль, и useCurrentUser принёс новую
      if (newRole && !authStore.user?.role) {
        const isAdminUser = isRoleAdmin(newRole)
        if (import.meta.dev) {
          console.log(
            `🔄 currentUserData.role обновился: "${newRole}", isAdmin=${isAdminUser}`
          )
        }
        dataStore.setIsAdmin(isAdminUser)
      }
    }
  )

  // ========================================
  // 🎯 ОБРАБОТКА ОШИБОК
  // ========================================
  watch(
    priceError,
    (err) => {
      dataStore.setError(err)
    },
    // flush: 'sync' — чтобы текст ошибки попал в SSR-разметку до рендера
    // и совпал с клиентской гидратацией (см. комментарий выше про isLoading).
    { immediate: true, flush: 'sync' },
  )

  // ========================================
  // 📥 ЗАГРУЗКА СПИСКА СТРАНИЦ (навигация)
  // ========================================
  const { data: pagesData, error: pagesError } = useAsyncData<PricePage[]>(
    'price-pages',
    () => $fetch<PricePage[]>('/api/price/pages'),
    {
      server: true,
      lazy: false,
    },
  )

  if (pagesError.value) {
    // Кратковременный сбой при загрузке списка категорий НЕ должен превращать
    // страницу в HTTP 500 (иначе Яндекс индексирует "Ошибка 500 | ГлавПрофи").
    // Просто оставляем пустую навигацию — сам прайс подтянется отдельным запросом.
    console.error('[usePriceStores] Не удалось загрузить список категорий прайса:', pagesError.value)
  }

  // ========================================
  // 🛡️ ЗАЩИТА ОТ ПОТЕРИ ДАННЫХ
  // ========================================
  onBeforeRouteLeave((to, from) => {
    if (editStore.hasUnsavedChanges) {
      const answer = window.confirm(
        'У вас есть несохранённые изменения. Покинуть страницу?',
      )
      return answer
    }
    return true
  })

  const handleBeforeUnload = (e: BeforeUnloadEvent) => {
    if (editStore.hasUnsavedChanges) {
      e.preventDefault()
      e.returnValue = ''
    }
  }

  if (import.meta.client) {
    onMounted(() => window.addEventListener('beforeunload', handleBeforeUnload))
  }

  onUnmounted(() => {
    isComponentMounted = false
    // Только dev: при переходах между разделами прайса это лог на каждый unmount.
    if (import.meta.dev) {
      console.log('[usePriceStores] Размонтирование — сброс всех Pinia-сторов')
    }
    uiStore.resetUIState()
    editStore.clearAllEditStates()
    if (import.meta.client) {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  })

  /**
   * Дерево прайса текущего раздела — для подстановки цен в FAQ страницы.
   *
   * ⚠️ Отдаём именно `dataStore.works`, а не копию: ответы FAQ читают цены
   * по `price_items.id` (см. prices/data/pricesFaq.ts) и должны обновляться
   * вместе с таблицей прайса при правках в CRM.
   */
  const priceCategories = computed(() => dataStore.works)

  return {
    pricePayload,
    priceError,
    refreshData,
    pagesData,
    pagesError,
    currentSlug,
    priceCategories,
  }
}
