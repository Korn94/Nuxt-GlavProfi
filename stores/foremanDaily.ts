// stores/foremanDaily.ts
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useApi } from '~/composables/useApi' // 👈 Новый импорт
import type {
  DailyAssignment,
  DailyWorker,
  ActiveObject,
  BulkAssignmentPayload,
  SplitMode
} from '~/types/daily-assignments'

// ── Даты (МСК, детерминированно на сервере и клиенте) ─────────────────────
/**
 * Ключ даты «YYYY-MM-DD» по московскому времени.
 *
 * ⚠️ Раньше здесь был `toISOString().slice(0, 10)` — это UTC-дата, поэтому
 * в МСК с 00:00 до 03:00 «сегодня» оставалось вчерашним днём.
 * `timeZone` указан явно (как в `shared/utils/priceDates.ts`): сервер (UTC)
 * и браузер (МСК) получают одинаковую строку → нет hydration mismatch.
 *
 * Сервер хранит дату подневки как календарную метку (`new Date('YYYY-MM-DD')`
 * → `toISOString().slice(0, 10)` в daily-assignments.get.ts), поэтому метка
 * остаётся неизменной при любом часовом поясе клиента.
 */
const MOSCOW_DATE_KEY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Europe/Moscow',
})

function moscowDateKey(date: Date): string {
  return MOSCOW_DATE_KEY_FORMATTER.format(date)
}

/** Сдвиг ключа «YYYY-MM-DD» на N дней (арифметика в UTC — без TZ-сюрпризов). */
function shiftDateKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10)
}

/** МСК — фиксированный UTC+3 (без перехода на летнее время). */
const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000

/** Миллисекунд до следующей московской полуночи (+1 с запаса). */
function msUntilNextMoscowMidnight(): number {
  const moscowNow = Date.now() + MOSCOW_OFFSET_MS
  const dayMs = 24 * 60 * 60 * 1000
  const nextMidnight = (Math.floor(moscowNow / dayMs) + 1) * dayMs
  return nextMidnight - moscowNow + 1000
}

export const useForemanDailyStore = defineStore('foremanDaily', () => {
  // ── Состояние ──────────────────────────────────────────────────────────
  const assignments = ref<Map<string, DailyAssignment[]>>(new Map())
  const dailyRates = ref<Map<number, number>>(new Map())
  const activeObjects = ref<ActiveObject[]>([])
  const workers = ref<DailyWorker[]>([])
  const bulkSelection = ref<{ workerId: number; dates: string[] } | null>(null)
  const editMode = ref<SplitMode>('percent')
  const loading = ref(false)
  const error = ref<string | null>(null)

  // ── Даты ───────────────────────────────────────────────────────────────
  const editableDaysLimit = 30

  /**
   * «Сегодня» по Москве — реактивный штамп, чтобы даты не застывали при
   * открытой вкладке (раньше `todayStr`/`minEditableDate` считались один раз
   * при создании стора и после полуночи оставались вчерашними).
   */
  const todayStamp = ref<string>(moscowDateKey(new Date()))

  const todayStr = computed(() => todayStamp.value)

  const minEditableDate = computed(() => shiftDateKey(todayStamp.value, -editableDaysLimit))

  // Пересчёт в московскую полночь. Только клиент и один setTimeout на вкладку.
  // ⚠️ Не снимаем таймер в clear(): экземпляр стора живёт всё время вкладки,
  // и после logout/login (resetSessionStores → clear()) даты не должны «застыть».
  if (process.client) {
    // Синхронизация с реальной датой клиента: полночь могла пройти между
    // SSR-рендером и гидратацией — иначе штамп остался бы «вчерашним» до
    // следующей полуночи.
    todayStamp.value = moscowDateKey(new Date())

    const scheduleNextDay = () => {
      setTimeout(() => {
        todayStamp.value = moscowDateKey(new Date())
        scheduleNextDay()
      }, msUntilNextMoscowMidnight())
    }
    scheduleNextDay()
  }

  const workersWithDailyRate = computed(() =>
    workers.value.filter(w => w.dailyRate > 0)
  )

  function isDateEditable(date: string): boolean {
    return date >= minEditableDate.value && date <= todayStr.value
  }

  function getGroupByDate(workerId: number, date: string): DailyAssignment[] {
    const key = `${workerId}_${date}`
    return assignments.value.get(key) ?? []
  }

  function getWorkerRate(workerId: number): number {
    return dailyRates.value.get(workerId) ?? 0
  }

  // ── Действия ───────────────────────────────────────────────────────────
  async function fetchWorkers() {
    const api = useApi() // 👈 Инициализация useApi внутри функции
    error.value = null
    if (import.meta.dev) {
      console.log('[Store:foremanDaily] Загрузка списка рабочих/мастеров с подневкой...')
    }
    try {
      // 👇 GET через useApi — токен и credentials автоматически
      const data = await api.get<DailyWorker[]>('/api/works/daily-work/workers-with-daily-rate')
      workers.value = data || []
      data.forEach(w => {
        if (w.dailyRate > 0) dailyRates.value.set(w.id, w.dailyRate)
      })
      if (import.meta.dev) {
        console.log(`[Store:foremanDaily] Загружено рабочих: ${workers.value.length}`)
      }
    } catch (e: any) {
      console.error('[Store:foremanDaily] Ошибка загрузки рабочих:', e)
      error.value = e.message || 'Не удалось загрузить список'
    }
  }

  async function fetchActiveObjects() {
    const api = useApi() // 👈 Инициализация
    error.value = null
    if (import.meta.dev) {
      console.log('[Store:foremanDaily] Загрузка активных объектов...')
    }
    try {
      const data = await api.get<ActiveObject[]>('/api/works/daily-work/active-objects')
      activeObjects.value = data || []
      if (import.meta.dev) {
        console.log(`[Store:foremanDaily] Загружено объектов: ${activeObjects.value.length}`)
      }
    } catch (e: any) {
      console.error('[Store:foremanDaily] Ошибка загрузки объектов:', e)
      error.value = e.message || 'Не удалось загрузить объекты'
    }
  }

  async function fetchAssignments(workerId: number, contractorType: DailyWorker['contractorType'], from: string, to: string) {
    const api = useApi() // 👈 Инициализация
    if (import.meta.dev) {
      console.log(`[Store:foremanDaily] Загрузка назначений для ${contractorType} #${workerId} с ${from} по ${to}`)
    }
    
    try {
      // 👇 Параметры передаются через объект { params: {...} }
      const data = await api.get<DailyAssignment[]>(
        '/api/works/daily-work/daily-assignments',
        { params: { workerId, contractorType, from, to } }
      )
      
      const grouped = new Map<string, DailyAssignment[]>()
      data.forEach(assignment => {
        const key = `${assignment.workerId}_${assignment.date}`
        if (!grouped.has(key)) grouped.set(key, [])
        grouped.get(key)!.push(assignment)
      })
      
      grouped.forEach((vals, key) => {
        // Сортируем по objectId для консистентного отображения цветов
        vals.sort((a, b) => a.objectId - b.objectId)
        assignments.value.set(key, vals)
      })
      if (import.meta.dev) {
        console.log(`[Store:foremanDaily] Кэшировано ${grouped.size} дней назначений`)
      }
    } catch (e: any) {
      console.error('[Store:foremanDaily] Ошибка загрузки назначений:', e)
      error.value = e.message || 'Не удалось загрузить историю'
    }
  }

  async function saveAssignment(payload: DailyAssignment) {
    const api = useApi() // 👈 Инициализация
    if (import.meta.dev) {
      console.log(`[Store:foremanDaily] Сохранение назначения на ${payload.date}`)
    }
    try {
      // 👇 POST через useApi — body сериализуется автоматически, credentials не нужны
      const res = await api.post<{ id: number } & Omit<DailyAssignment, 'id'>>('/api/works', {
        contractorId: payload.workerId,
        contractorType: payload.contractorType,
        objectId: payload.objectId,
        workerAmount: payload.amount.toString(),
        operationDate: payload.date,
        workSource: 'daily',
        workTypes: 'Подневка'
      })

      const key = `${payload.workerId}_${payload.date}`
      const current: DailyAssignment[] = assignments.value.get(key) ?? []
      const idx = current.findIndex(a => a.id !== undefined && a.id === payload.id)
      
      const newEntry: DailyAssignment = { 
        ...payload, 
        id: res.id 
      }
      
      if (idx !== -1) {
        current[idx] = newEntry
      } else {
        current.push(newEntry)
      }

      // Сортируем по objectId для консистентного отображения цветов
      current.sort((a, b) => a.objectId - b.objectId)
      assignments.value.set(key, current)
      if (import.meta.dev) {
        console.log('[Store:foremanDaily] Назначение успешно сохранено')
      }
      return res
    } catch (e: any) {
      console.error('[Store:foremanDaily] Ошибка сохранения:', e)
      throw e
    }
  }

  async function deleteAssignment(id: number) {
    const api = useApi() // 👈 Инициализация
    if (import.meta.dev) {
      console.log(`[Store:foremanDaily] Удаление записи #${id}`)
    }
    try {
      // 👇 DELETE через useApi
      await api.delete(`/api/works/${id}`)

      // Точечное удаление: правим Map на месте (реактивность Map в Vue 3
      // инструментирована — set/delete триггерят подписчиков), а не
      // пересобираем весь кэш назначений.
      for (const [key, arr] of assignments.value) {
        let removed = false
        const filtered = arr.filter(a => {
          if (a.id === undefined) return true
          if (a.id === id) {
            removed = true
            return false
          }
          return true
        })

        if (!removed) continue

        if (filtered.length === 0) {
          assignments.value.delete(key)
        } else {
          // Сортируем по objectId для консистентного отображения цветов
          filtered.sort((a, b) => a.objectId - b.objectId)
          assignments.value.set(key, filtered)
        }
      }

      if (import.meta.dev) {
        console.log('[Store:foremanDaily] Запись удалена и кэш обновлен')
      }
    } catch (e: any) {
      console.error('[Store:foremanDaily] Ошибка удаления:', e)
      throw e
    }
  }

  async function applyBulk(payload: BulkAssignmentPayload) {
    const api = useApi() // 👈 Инициализация
    if (import.meta.dev) {
      console.log(`[Store:foremanDaily] Массовое применение на ${payload.dates.length} дней`)
    }
    loading.value = true
    
    try {
      // 👇 POST с телом через useApi
      const response = await api.post<{ success: boolean; count: number; ids: number[] }>(
        '/api/works/daily-work/bulk',
        {
          workerId: payload.workerId,
          contractorType: payload.contractorType,
          assignments: payload.assignments.map(a => ({
            objectId: a.objectId,
            amount: a.amount.toString()
          })),
          dates: payload.dates
        }
      )

      payload.dates.forEach((date, dateIdx) => {
        const key = `${payload.workerId}_${date}`
        
        const newAssignments = payload.assignments.map((obj, objIdx) => {
          const flatIndex = dateIdx * payload.assignments.length + objIdx
          const newId = response.ids[flatIndex]
          
          return {
            ...obj,
            workerId: payload.workerId,
            contractorType: payload.contractorType,
            date,
            id: newId,
            workSource: 'daily' as const
          }
        })
        
        // Сортируем по objectId для консистентного отображения цветов
        newAssignments.sort((a, b) => a.objectId - b.objectId)
        assignments.value.set(key, newAssignments)
      })

      if (import.meta.dev) {
        console.log(`[Store:foremanDaily] Массовое применение завершено: ${response.count} записей`)
      }
      
    } catch (e: any) {
      console.error('[Store:foremanDaily] Ошибка массового применения:', e)
      throw e
    } finally {
      loading.value = false
    }
  }

  // ── Утилиты расчета ────────────────────────────────────────────────────
  function roundTo50(value: number): number {
    return Math.round(value / 50) * 50
  }

  function calculateSplit(dailyRate: number, splits: { percentage: number }[]): number[] {
    if (splits.length === 0) return []
    
    const raw = splits.map(s => (dailyRate * s.percentage) / 100)
    const rounded = raw.map(r => roundTo50(r))
    const diff = dailyRate - rounded.reduce((sum, val) => sum + val, 0)
    
    if (diff !== 0) {
      let maxIdx = 0
      let maxPerc = -Infinity
      for (const [i, s] of splits.entries()) {
        if (s.percentage > maxPerc) {
          maxPerc = s.percentage
          maxIdx = i
        }
      }
      rounded[maxIdx]! += diff
    }
    
    return rounded
  }

  function validateTotal(amounts: number[], dailyRate: number): boolean {
    const sum = amounts.reduce((acc, val) => acc + val, 0)
    return Math.abs(sum - dailyRate) < 0.01
  }

  // ── Сброс состояния (logout / смена пользователя) ──────────────────────
  function clear() {
    assignments.value = new Map()
    dailyRates.value = new Map()
    activeObjects.value = []
    workers.value = []
    bulkSelection.value = null
    editMode.value = 'percent'
    loading.value = false
    error.value = null
  }

  // ── Возврат интерфейса стора ───────────────────────────────────────────
  return {
    assignments,
    dailyRates,
    activeObjects,
    workers,
    bulkSelection,
    editMode,
    loading,
    error,
    todayStr,
    minEditableDate,
    workersWithDailyRate,
    isDateEditable,
    getGroupByDate,
    getWorkerRate,
    fetchWorkers,
    fetchActiveObjects,
    fetchAssignments,
    saveAssignment,
    deleteAssignment,
    applyBulk,
    calculateSplit,
    validateTotal,
    clear
  }
})
