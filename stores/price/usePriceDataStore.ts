// stores\price\usePriceDataStore.ts
/**
 * 📊 Data-стор раздела прайс-листа.
 *
 * Отвечает за:
 * - Хранение реактивного дерева прайса (полученного из useAsyncData на странице)
 * - CRUD операции с оптимистичными обновлениями (мгновенная реакция UI + откат при ошибке)
 * - Согласование созданных записей с сервером: реальный `id` из ответа POST вместо
 *   временного отрицательного (см. `commitCreatedId` — там же, почему список
 *   не перезапрашивается)
 * - Drag & Drop (изменение порядка элементов)
 * - Копирование названий в буфер обмена
 * - Интеграцию с UI-стором (автооткрытие аккордеонов при добавлении элементов)
 *
 * ВАЖНО: Это "чистый" State Manager. Он НЕ делает HTTP-запросов для первичной загрузки.
 * Все данные передаются через метод `setData()` со страницы [category].vue,
 * где вызов useAsyncData находится в правильном месте для работы Nuxt Suspense.
 */

import { defineStore } from 'pinia'
import { ref, toRaw } from 'vue'
import { useAuthStore } from 'stores/auth'
import { usePriceUIStore } from './usePriceUIStore'
import type {
  PriceCategory,
  PriceSubcategory,
  PriceWorkItem,
  PriceDetailItem,
  PriceDopworkItem,
  PriceEntity,
  NewWorkForm,
  NewDetailForm,
  NewDopworkForm,
  ReorderItem,
  ApiPriceListResponse,
  ApiCreateResponse,
  ApiUpdateResponse,
  ApiDeleteResponse,
  PricePayload,
} from './types'

export const usePriceDataStore = defineStore('price-data', () => {
  // ========================================
  // 📊 РЕАКТИВНОЕ СОСТОЯНИЕ
  // ========================================
  /** Реактивное дерево категорий прайса */
  const works = ref<PriceCategory[]>([])
  /**
   * Максимум `updatedAt` по дереву (timestamp мс) — для бейджа «Обновлено» и
   * `dateModified` в JSON-LD.
   *
   * ⚠️ Считается на сервере из сырого ответа API до `stripPricePayload`, потому
   * что сами даты узлов в payload больше не сериализуются (447 дат — ~18 КБ).
   * Скаляр попадает в состояние стора и гидратируется вместе с деревом.
   */
  const treeUpdatedAt = ref(0)
  /** Текущий пользователь — админ/менеджер? */
  const isAdmin = ref(false)
  /** Флаг загрузки */
  const isLoading = ref(false)
  /** Сообщение об ошибке загрузки */
  const errorMessage = ref('')

  // ========================================
  // 🛠️ ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
  // ========================================

  /**
   * Снапшот дерева прайса для оптимистичных обновлений.
   *
   * ⚠️ `structuredClone(works.value)` на реактивном прокси падает с
   * `DataCloneError` — поэтому сначала `toRaw()`. В отличие от прежнего
   * `JSON.parse(JSON.stringify(...))`:
   * - быстрее (нет сериализации в строку и обратно);
   * - сохраняет `Date` (раньше при откате `createdAt`/`updatedAt` становились
   *   ISO-строками).
   */
  function snapshotTree(): PriceCategory[] {
    return structuredClone(toRaw(works.value))
  }

  /**
   * Парсит цену из формы (string | number) в формат для БД.
   */
  function parsePrice(price: string | number): number {
    if (typeof price === 'number') return price
    const parsed = String(price).replace(',', '.').replace(/\s+/g, '')
    const num = parseFloat(parsed)
    if (isNaN(num)) throw new Error('Цена должна быть числом')
    return num
  }

  /**
   * Получение заголовков для API-запросов (включая авторизацию).
   */
  function getApiHeaders(): Record<string, string> {
    const authStore = useAuthStore()
    const headers: Record<string, string> = {}
    if (authStore.token) {
      headers.Authorization = `Bearer ${authStore.token}`
    }
    return headers
  }

  // ========================================
  // 🔄 ПРИЁМ ДАННЫХ СО СТРАНИЦЫ
  // ========================================

  /**
   * Преобразует ответ API во внутреннюю структуру с UI-полями.
   */
  function transformPriceData(data: ApiPriceListResponse | null): PriceCategory[] {
    if (!data?.categories) return []

    /**
     * ⚠️ `type` и `isCopied` здесь НЕ добавляем: это состояние уходит в payload
     * (Pinia сериализуется целиком), а на 370 позициях эти поля стоят ~9 КБ.
     * `type` при гидратации не нужен — `copyToClipboard` различает доп. работы
     * по форме объекта; `isCopied` — falsy-флаг для UI, ставится при клике.
     */
    return data.categories.map((category): PriceCategory => ({
      ...category,
      subcategories: (category.subcategories || []).map((subcategory): PriceSubcategory => ({
        ...subcategory,
        items: (subcategory.items || []).map((item): PriceWorkItem => ({
          ...item,
          details: (item.details || []).map((detail): PriceDetailItem => ({
            ...detail,
            unit: detail.unit || item.unit,
          })),
          dopworks: (item.dopworks || []).map((dopwork): PriceDopworkItem => ({
            ...dopwork,
          })),
        })),
      })),
    }))
  }

  /**
   * Принимает данные из useAsyncData со страницы [category].vue.
   * Заполняет `works` и `isAdmin` до первого рендеринга (и на сервере, и на клиенте).
   */
  const setData = (payload: PricePayload | null | undefined) => {
    if (payload?.priceData) {
      works.value = transformPriceData(payload.priceData)
      isAdmin.value = payload.isAdminUser
      treeUpdatedAt.value = payload.treeUpdatedAt ?? 0
    } else {
      // Очищаем данные, если payload сброшен (например, при уходе со страницы)
      works.value = []
      isAdmin.value = false
      treeUpdatedAt.value = 0
    }
  }

  /**
   * Обновляет ТОЛЬКО флаг роли (без перезаписи дерева).
   *
   * ⚠️ Именно отдельный метод, а не `setData`: `setData` без `priceData`
   * очищает дерево (`works.value = []`). Раньше роль догружали через `setData`,
   * передавая дерево обратно из `pricePayload` — но само дерево в payload
   * `useAsyncData` больше не ездит (оно живёт в состоянии Pinia, см.
   * app/composables/usePriceStores.ts), поэтому повторная передача затёрла бы
   * прайс пустотой.
   */
  const setIsAdmin = (value: boolean) => {
    isAdmin.value = Boolean(value)
  }

  /**
   * Обработка ошибки загрузки (приходит со страницы).
   */
  const setError = (err: any) => {
    if (err) {
      errorMessage.value = err.message || err.statusMessage || 'Ошибка загрузки данных'
    } else {
      errorMessage.value = ''
    }
  }

  /**
   * Управление флагом загрузки (показ спиннера).
   * Связывается с `pending` из useAsyncData на странице [category].vue.
   * При начале загрузки сбрасываем старую ошибку, чтобы не показывать её во время запроса.
   */
  const setLoading = (value: boolean) => {
    isLoading.value = value
    if (value) {
      errorMessage.value = ''
    }
  }

  // ========================================
  // 🎯 CRUD: ОБЩИЙ ПАТТЕРН ОПТИМИСТИЧНОГО ОБНОВЛЕНИЯ
  // ========================================

  /**
   * Универсальная обёртка для оптимистичных обновлений.
   * 1. Создаёт snapshot текущего состояния
   * 2. Мгновенно применяет изменения в UI
   * 3. Делает API-запрос
   * 4. При ошибке — откатывает к snapshot
   *
   * `onSuccess` получает ответ API: создающим методам он нужен, чтобы заменить
   * временный `id` на реальный (см. `commitCreatedId`).
   */
  async function optimisticUpdate(
    actionName: string,
    applyOptimistic: () => void,
    apiCall: () => Promise<any>,
    onSuccess?: (result: any) => void,
  ) {
    const snapshot = snapshotTree()
    // Снимок скаляра даты: оптимистичное создание двигает дату «Обновлено»,
    // и при откате она должна вернуться к прежнему значению (как и дерево).
    const snapshotTreeUpdatedAt = treeUpdatedAt.value
    applyOptimistic()

    try {
      const result = await apiCall()
      if (import.meta.dev) {
        console.log(`✅ ${actionName}: успешно`)
      }
      if (onSuccess) onSuccess(result)
      return result
    } catch (err: any) {
      console.error(`❌ ${actionName}: откат`, err)
      works.value = snapshot
      treeUpdatedAt.value = snapshotTreeUpdatedAt
      throw err
    }
  }

  // ========================================
  // 🆔 СОГЛАСОВАНИЕ СОЗДАННЫХ ЗАПИСЕЙ
  // ========================================

  /**
   * Подставляет реальный `id` из ответа POST в оптимистично созданный узел.
   *
   * ⚠️ Почему НЕ перезагрузка списка (`refresh` из `useAsyncData`), которая
   * раньше здесь планировалась:
   * `/api/price/list/<slug>` отдаётся `defineCachedEventHandler` с
   * `maxAge: 300` и `swr: true` (server/api/price/list/[slug].get.ts), а
   * инвалидации этого кэша на мутациях нет. Запрос сразу после создания вернул
   * бы ДОмутационный список — только что добавленная позиция исчезла бы с
   * экрана (и могла не появиться ещё до 5 минут: при `swr` первый запрос после
   * истечения `maxAge` всё равно отдаёт старое тело, а обновляет кэш в фоне).
   * Поэтому источник истины для `id` — ответ POST (`{ id }`), а список не
   * перезапрашиваем.
   *
   * ⚠️ Без этой подстановки `id` оставался отрицательным (`tempIdCounter`), и
   * любая следующая операция над новой записью уходила в 404:
   * PUT/DELETE `/api/price/items/-1` → «Запись не найдена» → откат
   * оптимистичного изменения. То есть добавить позицию, а затем сразу её
   * отредактировать или удалить было нельзя.
   */
  function commitCreatedId<T extends { id: number }>(
    node: T | null | undefined,
    created: ApiCreateResponse | null | undefined,
  ): void {
    if (node && created?.id) node.id = created.id
  }

  // ========================================
  // 🔍 ПОИСК ЭЛЕМЕНТОВ В ДЕРЕВЕ
  // ========================================

  const findCategory = (id: number) => works.value.find(c => c.id === id)

  const findSubcategory = (id: number): PriceSubcategory | null => {
    for (const category of works.value) {
      const sub = category.subcategories.find(s => s.id === id)
      if (sub) return sub
    }
    return null
  }

  const findItem = (id: number): PriceWorkItem | null => {
    for (const category of works.value) {
      for (const subcategory of category.subcategories) {
        const item = subcategory.items.find(i => i.id === id)
        if (item) return item
      }
    }
    return null
  }

  const findDetail = (
    id: number,
  ): { detail: PriceDetailItem; parent: PriceWorkItem } | null => {
    for (const category of works.value) {
      for (const subcategory of category.subcategories) {
        for (const item of subcategory.items) {
          const detail = item.details.find(d => d.id === id)
          if (detail) return { detail, parent: item }
        }
      }
    }
    return null
  }

  const findDopwork = (
    id: number,
  ): { dopwork: PriceDopworkItem; parent: PriceWorkItem } | null => {
    for (const category of works.value) {
      for (const subcategory of category.subcategories) {
        for (const item of subcategory.items) {
          const dopwork = item.dopworks.find(d => d.id === id)
          if (dopwork) return { dopwork, parent: item }
        }
      }
    }
    return null
  }

  // ========================================
  // ✏️ UPDATE методы
  // ========================================

  const updateCategory = async (id: number, data: Partial<PriceCategory>) => {
    await optimisticUpdate(
      `Обновление категории #${id}`,
      () => {
        const cat = findCategory(id)
        if (cat) Object.assign(cat, data)
      },
      () =>
        $fetch<ApiUpdateResponse<PriceCategory>>(`/api/price/categories/${id}`, {
          method: 'PUT',
          body: data,
          headers: getApiHeaders(),
        }),
    )
  }

  const updateSubcategory = async (id: number, data: Partial<PriceSubcategory>) => {
    await optimisticUpdate(
      `Обновление подкатегории #${id}`,
      () => {
        const sub = findSubcategory(id)
        if (sub) Object.assign(sub, data)
      },
      () =>
        $fetch<ApiUpdateResponse<PriceSubcategory>>(`/api/price/subcategories/${id}`, {
          method: 'PUT',
          body: data,
          headers: getApiHeaders(),
        }),
    )
  }

  const updateItem = async (id: number, data: Partial<PriceWorkItem>) => {
    await optimisticUpdate(
      `Обновление работы #${id}`,
      () => {
        const item = findItem(id)
        if (item) Object.assign(item, data)
      },
      () =>
        $fetch<ApiUpdateResponse<PriceWorkItem>>(`/api/price/items/${id}`, {
          method: 'PUT',
          body: {
            ...data,
            price: data.price !== undefined ? parsePrice(data.price) : undefined,
          },
          headers: getApiHeaders(),
        }),
    )
  }

  const updateDetail = async (id: number, data: Partial<PriceDetailItem>) => {
    await optimisticUpdate(
      `Обновление детали #${id}`,
      () => {
        const found = findDetail(id)
        if (found) Object.assign(found.detail, data)
      },
      () =>
        $fetch<ApiUpdateResponse<PriceDetailItem>>(`/api/price/details/${id}`, {
          method: 'PUT',
          body: {
            ...data,
            price: data.price !== undefined ? parsePrice(data.price) : undefined,
          },
          headers: getApiHeaders(),
        }),
    )
  }

  const updateDopwork = async (id: number, data: Partial<PriceDopworkItem>) => {
    await optimisticUpdate(
      `Обновление доп. работы #${id}`,
      () => {
        const found = findDopwork(id)
        if (found) Object.assign(found.dopwork, data)
      },
      () =>
        $fetch<ApiUpdateResponse<PriceDopworkItem>>(`/api/price/dopworks/${id}`, {
          method: 'PUT',
          body: {
            ...data,
            price: data.price !== undefined ? parsePrice(data.price) : undefined,
          },
          headers: getApiHeaders(),
        }),
    )
  }

  // ========================================
  // ➕ ADD методы
  // ========================================

  let tempIdCounter = -1

  const addCategory = async (pageId: number, name: string) => {
    const tempId = tempIdCounter--

    await optimisticUpdate(
      `Добавление категории "${name}"`,
      () => {
        works.value.push({
          id: tempId,
          pageId,
          name,
          order: works.value.length,
          subcategories: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        // Новая запись меняет дату «Обновлено» — как и раньше через updatedAt узла
        treeUpdatedAt.value = Date.now()
      },
      () =>
        $fetch<ApiCreateResponse>('/api/price/categories', {
          method: 'POST',
          body: { pageId, name },
          headers: getApiHeaders(),
        }),
      (created) => {
        // Реальный id вместо tempId: иначе PUT/DELETE уйдут на /api/price/categories/-1
        commitCreatedId(findCategory(tempId), created)
      },
    )
  }

  const addSubcategory = async (categoryId: number, name: string) => {
    const category = findCategory(categoryId)
    if (!category) throw new Error('Категория не найдена')

    const tempId = tempIdCounter--

    await optimisticUpdate(
      `Добавление подкатегории "${name}"`,
      () => {
        category.subcategories.push({
          id: tempId,
          categoryId,
          name,
          order: category.subcategories.length,
          items: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        treeUpdatedAt.value = Date.now()
      },
      () =>
        $fetch<ApiCreateResponse>('/api/price/subcategories', {
          method: 'POST',
          body: { categoryId, name },
          headers: getApiHeaders(),
        }),
      (created) => {
        commitCreatedId(findSubcategory(tempId), created)
      },
    )
  }

  const addItem = async (subcategoryId: number, form: NewWorkForm) => {
    const subcategory = findSubcategory(subcategoryId)
    if (!subcategory) throw new Error('Подкатегория не найдена')

    const price = parsePrice(form.price)
    const tempId = tempIdCounter--

    await optimisticUpdate(
      `Добавление работы "${form.name}"`,
      () => {
        subcategory.items.push({
          id: tempId,
          subCategoryId: subcategoryId,
          name: form.name,
          unit: form.unit,
          price,
          order: subcategory.items.length,
          type: 'item',
          isCopied: false,
          details: [],
          dopworks: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        treeUpdatedAt.value = Date.now()
      },
      () =>
        $fetch<ApiCreateResponse>('/api/price/items', {
          method: 'POST',
          body: {
            subCategoryId: subcategoryId,
            name: form.name,
            unit: form.unit,
            price: price.toString(),
          },
          headers: getApiHeaders(),
        }),
      (created) => {
        commitCreatedId(findItem(tempId), created)
        // ✅ Автооткрытие подкатегории через прямой вызов UI-стора
        usePriceUIStore().openSubcategory(subcategoryId)
      },
    )
  }

  const addDetail = async (itemId: number, form: NewDetailForm) => {
    const item = findItem(itemId)
    if (!item) throw new Error('Работа не найдена')

    const price = parsePrice(form.price)
    const tempId = tempIdCounter--

    await optimisticUpdate(
      `Добавление детали "${form.name}"`,
      () => {
        item.details.push({
          id: tempId,
          itemId,
          name: form.name,
          unit: form.unit || item.unit,
          price,
          order: item.details.length,
          type: 'detail',
          isCopied: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        treeUpdatedAt.value = Date.now()
      },
      () =>
        $fetch<ApiCreateResponse>('/api/price/details', {
          method: 'POST',
          body: {
            itemId,
            name: form.name,
            unit: form.unit,
            price: price.toString(),
          },
          headers: getApiHeaders(),
        }),
      (created) => {
        commitCreatedId(findDetail(tempId)?.detail, created)
        // ✅ Автооткрытие вложенных элементов работы
        usePriceUIStore().openSubItemsFor(itemId)
      },
    )
  }

  const addDopwork = async (itemId: number, form: NewDopworkForm) => {
    const item = findItem(itemId)
    if (!item) throw new Error('Работа не найдена')

    const price = parsePrice(form.price)
    const tempId = tempIdCounter--

    await optimisticUpdate(
      `Добавление доп. работы "${form.dopwork}"`,
      () => {
        item.dopworks.push({
          id: tempId,
          itemId,
          label: form.label || null,
          dopwork: form.dopwork,
          unit: form.unit || item.unit,
          price,
          order: item.dopworks.length,
          type: 'dopwork',
          isCopied: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        treeUpdatedAt.value = Date.now()
      },
      () =>
        $fetch<ApiCreateResponse>('/api/price/dopworks', {
          method: 'POST',
          body: {
            itemId,
            label: form.label || null,
            dopwork: form.dopwork,
            unit: form.unit,
            price: price.toString(),
          },
          headers: getApiHeaders(),
        }),
      (created) => {
        commitCreatedId(findDopwork(tempId)?.dopwork, created)
        // ✅ Автооткрытие вложенных элементов работы
        usePriceUIStore().openSubItemsFor(itemId)
      },
    )
  }

  // ========================================
  // 🗑️ REMOVE методы
  // ========================================

  const removeCategory = async (id: number) => {
    await optimisticUpdate(
      `Удаление категории #${id}`,
      () => {
        const index = works.value.findIndex(c => c.id === id)
        if (index !== -1) works.value.splice(index, 1)
      },
      () =>
        $fetch<ApiDeleteResponse>(`/api/price/categories/${id}`, {
          method: 'DELETE',
          headers: getApiHeaders(),
        }),
    )
  }

  const removeSubcategory = async (id: number) => {
    await optimisticUpdate(
      `Удаление подкатегории #${id}`,
      () => {
        for (const category of works.value) {
          const index = category.subcategories.findIndex(s => s.id === id)
          if (index !== -1) {
            category.subcategories.splice(index, 1)
            break
          }
        }
      },
      () =>
        $fetch<ApiDeleteResponse>(`/api/price/subcategories/${id}`, {
          method: 'DELETE',
          headers: getApiHeaders(),
        }),
    )
  }

  const removeItem = async (id: number) => {
    await optimisticUpdate(
      `Удаление работы #${id}`,
      () => {
        for (const category of works.value) {
          for (const subcategory of category.subcategories) {
            const index = subcategory.items.findIndex(i => i.id === id)
            if (index !== -1) {
              subcategory.items.splice(index, 1)
              return
            }
          }
        }
      },
      () =>
        $fetch<ApiDeleteResponse>(`/api/price/items/${id}`, {
          method: 'DELETE',
          headers: getApiHeaders(),
        }),
    )
  }

  const removeDetail = async (id: number) => {
    await optimisticUpdate(
      `Удаление детали #${id}`,
      () => {
        for (const category of works.value) {
          for (const subcategory of category.subcategories) {
            for (const item of subcategory.items) {
              const index = item.details.findIndex(d => d.id === id)
              if (index !== -1) {
                item.details.splice(index, 1)
                return
              }
            }
          }
        }
      },
      () =>
        $fetch<ApiDeleteResponse>(`/api/price/details/${id}`, {
          method: 'DELETE',
          headers: getApiHeaders(),
        }),
    )
  }

  const removeDopwork = async (id: number) => {
    await optimisticUpdate(
      `Удаление доп. работы #${id}`,
      () => {
        for (const category of works.value) {
          for (const subcategory of category.subcategories) {
            for (const item of subcategory.items) {
              const index = item.dopworks.findIndex(d => d.id === id)
              if (index !== -1) {
                item.dopworks.splice(index, 1)
                return
              }
            }
          }
        }
      },
      () =>
        $fetch<ApiDeleteResponse>(`/api/price/dopworks/${id}`, {
          method: 'DELETE',
          headers: getApiHeaders(),
        }),
    )
  }

  // ========================================
  // 🔀 REORDER (Drag & Drop)
  // ========================================

  const reorderItems = async (entity: PriceEntity, items: ReorderItem[]) => {
    if (items.length === 0) return

    await optimisticUpdate(
      `Изменение порядка: ${entity} (${items.length} шт.)`,
      () => {
        const orderMap = new Map(items.map(i => [i.id, i.order]))

        const applyOrder = <T extends { id: number; order: number }>(arr: T[]) => {
          for (const item of arr) {
            const newOrder = orderMap.get(item.id)
            if (newOrder !== undefined) {
              item.order = newOrder
            }
          }
          arr.sort((a, b) => a.order - b.order)
        }

        switch (entity) {
          case 'categories':
            applyOrder(works.value)
            break
          case 'subcategories':
            for (const cat of works.value) applyOrder(cat.subcategories)
            break
          case 'items':
            for (const cat of works.value) {
              for (const sub of cat.subcategories) applyOrder(sub.items)
            }
            break
          case 'details':
            for (const cat of works.value) {
              for (const sub of cat.subcategories) {
                for (const item of sub.items) applyOrder(item.details)
              }
            }
            break
          case 'dopworks':
            for (const cat of works.value) {
              for (const sub of cat.subcategories) {
                for (const item of sub.items) applyOrder(item.dopworks)
              }
            }
            break
        }
      },
      () =>
        $fetch<{ success: true; updatedCount: number }>(`/api/price/${entity}/reorder`, {
          method: 'POST',
          body: { items },
          headers: getApiHeaders(),
        }),
    )
  }

  // ========================================
  // 📋 КОПИРОВАНИЕ В БУФЕР
  // ========================================

  const fallbackCopy = (text: string, item: PriceWorkItem | PriceDetailItem | PriceDopworkItem) => {
    const textArea = document.createElement('textarea')
    textArea.value = text
    textArea.style.cssText = 'position:fixed;opacity:0'
    document.body.appendChild(textArea)
    textArea.focus()
    textArea.select()

    try {
      document.execCommand('copy')
      item.isCopied = true
      setTimeout(() => {
        item.isCopied = false
      }, 3000)
    } catch (err) {
      console.error('Ошибка резервного копирования:', err)
    } finally {
      document.body.removeChild(textArea)
    }
  }

  const copyToClipboard = (
    item: PriceWorkItem | PriceDetailItem | PriceDopworkItem,
  ) => {
    // ⚠️ Различаем тип по форме объекта, а не по `item.type`: дискриминатор
    // больше не сериализуется в payload (см. transformPriceData), поэтому после
    // гидратации он `undefined`. У доп. работы есть поле `dopwork`, у остальных — `name`.
    let textToCopy = ''
    if ('dopwork' in item) {
      textToCopy = [item.label, item.dopwork].filter(Boolean).join(' ')
    } else {
      textToCopy = item.name
    }
    if (!textToCopy) return

    const markCopied = () => {
      item.isCopied = true
      setTimeout(() => {
        item.isCopied = false
      }, 3000)
    }

    if (import.meta.client && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(textToCopy)
        .then(markCopied)
        .catch(err => {
          console.error('Ошибка копирования:', err)
          fallbackCopy(textToCopy, item)
        })
    } else if (import.meta.client) {
      fallbackCopy(textToCopy, item)
    }
  }

  // ========================================
  // 🎁 ПУБЛИЧНЫЙ API
  // ========================================

  return {
    // Состояние
    works,
    treeUpdatedAt,
    isAdmin,
    isLoading,
    errorMessage,

    // Инициализация со страницы
    setData,
    setIsAdmin,
    setError,
    setLoading,

    // Update
    updateCategory,
    updateSubcategory,
    updateItem,
    updateDetail,
    updateDopwork,

    // Add
    addCategory,
    addSubcategory,
    addItem,
    addDetail,
    addDopwork,

    // Remove
    removeCategory,
    removeSubcategory,
    removeItem,
    removeDetail,
    removeDopwork,

    // Служебные
    reorderItems,
    copyToClipboard,
  }
})
