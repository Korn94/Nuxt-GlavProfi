// app/composables/boards/useBoardLog.ts
/**
 * 🕘 Загрузка журнала изменений доски (GET /api/boards/:id/log).
 *
 * Используется:
 * - `Boards/BoardLogDrawer.vue` — полный журнал доски с фильтрами и пагинацией;
 * - `Boards/TaskLog.vue` — «История» одной задачи (фиксированный фильтр taskId).
 *
 * Состояние локальное (не в сторе): журнал нужен только открытой панели/секции.
 */
import { computed, reactive, ref, unref, watch, type MaybeRef } from 'vue'
import { useApi } from '~/composables/useApi'
import { BOARD_LOG_PAGE_SIZE } from 'shared/constants/boardLog'
import type { BoardLogAction, BoardLogEntity } from 'shared/constants/boardLog'
import type {
  BoardLogActorDto,
  BoardLogEntityCounts,
  BoardLogEntryDto,
  BoardLogListResponse
} from 'shared/types/boardLog'

/** Быстрый выбор периода в фильтрах журнала */
export const BOARD_LOG_PERIODS = [
  { key: 'all', label: 'Всё' },
  { key: 'today', label: 'Сегодня' },
  { key: 'week', label: '7 дней' },
  { key: 'month', label: '30 дней' }
] as const
export type BoardLogPeriodKey = (typeof BOARD_LOG_PERIODS)[number]['key']

/** Локальный день 'YYYY-MM-DD' */
function toDayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Период → { from } (граница по локальному дню) */
export function boardLogPeriodRange(period: BoardLogPeriodKey, now: Date = new Date()): string | null {
  if (period === 'all') return null
  const date = new Date(now)
  if (period === 'today') return toDayKey(date)
  if (period === 'week') {
    date.setDate(date.getDate() - 6)
    return toDayKey(date)
  }
  if (period === 'month') {
    date.setDate(date.getDate() - 29)
    return toDayKey(date)
  }
  return null
}

export interface UseBoardLogOptions {
  boardId: MaybeRef<number | null | undefined>
  /** История конкретной задачи (фиксированный фильтр, UI фильтров не нужен) */
  taskId?: MaybeRef<number | null | undefined>
  /** ID текущего пользователя — для переключателя «Только мои» */
  mineUserId?: MaybeRef<number | null | undefined>
  pageSize?: number
}

export function useBoardLog(options: UseBoardLogOptions) {
  const api = useApi()
  const pageSize = options.pageSize ?? BOARD_LOG_PAGE_SIZE

  const filters = reactive({
    entity: null as BoardLogEntity | null,
    action: null as BoardLogAction | null,
    actorId: null as number | null,
    period: 'all' as BoardLogPeriodKey,
    onlyMine: false,
    q: ''
  })

  const items = ref<BoardLogEntryDto[]>([])
  const total = ref(0)
  const hasMore = ref(false)
  const actors = ref<BoardLogActorDto[]>([])
  const entityCounts = ref<BoardLogEntityCounts | null>(null)
  const loading = ref(false)
  const loadingMore = ref(false)
  const error = ref<string | null>(null)

  /** Есть ли активные фильтры (для кнопки «Сбросить») */
  const hasActiveFilters = computed(
    () =>
      Boolean(filters.entity) ||
      Boolean(filters.action) ||
      Boolean(filters.actorId) ||
      filters.period !== 'all' ||
      filters.onlyMine ||
      Boolean(filters.q.trim())
  )

  let requestId = 0

  function buildQuery(offset: number): Record<string, string | number> {
    const query: Record<string, string | number> = { limit: pageSize, offset }

    const taskId = unref(options.taskId)
    if (filters.entity) query.entity = filters.entity
    if (filters.action) query.action = filters.action

    const mineUserId = unref(options.mineUserId)
    const actorId = filters.onlyMine && mineUserId ? mineUserId : filters.actorId
    if (actorId) query.actorId = actorId
    if (taskId) query.taskId = taskId

    const from = boardLogPeriodRange(filters.period)
    if (from) query.from = from

    const search = filters.q.trim()
    if (search) query.q = search

    return query
  }

  /** Загрузить первую страницу (reset = true) или догрузить следующую */
  async function load(reset = true): Promise<void> {
    const boardId = Number(unref(options.boardId))
    if (!Number.isInteger(boardId) || boardId <= 0) {
      items.value = []
      total.value = 0
      hasMore.value = false
      return
    }

    const currentRequest = ++requestId

    if (reset) {
      loading.value = true
      error.value = null
    } else {
      if (loadingMore.value || !hasMore.value) return
      loadingMore.value = true
    }

    try {
      const response = await api.get<BoardLogListResponse>(`/api/boards/${boardId}/log`, {
        query: buildQuery(reset ? 0 : items.value.length)
      })
      if (currentRequest !== requestId) return

      if (reset) {
        items.value = response.items
      } else {
        const known = new Set(items.value.map(item => item.id))
        items.value = [...items.value, ...response.items.filter(item => !known.has(item.id))]
      }
      total.value = response.total
      hasMore.value = response.hasMore
      actors.value = response.actors
      entityCounts.value = response.entityCounts
    } catch (err: any) {
      if (currentRequest !== requestId) return
      error.value =
        err?.data?.statusMessage || err?.data?.message || err?.message || 'Не удалось загрузить журнал'
    } finally {
      if (currentRequest === requestId) {
        loading.value = false
        loadingMore.value = false
      }
    }
  }

  const reload = () => load(true)
  const loadMore = () => load(false)

  /** Сменить фильтр (сбрасывает пагинацию и перечитывает ленту) */
  function setFilter<K extends keyof typeof filters>(key: K, value: (typeof filters)[K]): void {
    if (filters[key] === value) return
    filters[key] = value
    void reload()
  }

  function resetFilters(): void {
    filters.entity = null
    filters.action = null
    filters.actorId = null
    filters.period = 'all'
    filters.onlyMine = false
    filters.q = ''
    void reload()
  }

  // Смена доски/задачи — перечитываем
  watch(
    () => [unref(options.boardId), unref(options.taskId)],
    () => {
      void reload()
    }
  )

  return {
    // state
    items,
    total,
    hasMore,
    actors,
    entityCounts,
    loading,
    loadingMore,
    error,
    filters,
    // getters
    hasActiveFilters,
    // actions
    load,
    reload,
    loadMore,
    setFilter,
    resetFilters
  }
}