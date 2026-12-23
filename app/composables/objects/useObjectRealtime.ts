// app/composables/objects/useObjectRealtime.ts
/**
 * Realtime для страницы объекта (/cabinet/objects/[id]) и списка объектов (/cabinet/objects).
 *
 * Как работает:
 * - сервер рассылает `object:changed` в комнаты object:{id}, object-group:{groupId}, objects:list
 *   (см. server/socket/handlers/objects.ts)
 * - композабл подписывается на нужные комнаты и дебаунсит события: серия изменений
 *   (например, «создать и оплатить» = 2 события) вызывает ОДИН перезапрос данных
 * - стратегия «инвалидация → перезагрузка»: событие не несёт данных, клиент сам
 *   перечитывает GET-эндпоинты (права и финансы проверяет сервер)
 *
 * ⚙️ socket.service грузится динамически (import()), чтобы не тянуть socket.io-client
 * в статический граф страницы — тот же приём, что в stores/socket/index.ts.
 */

import { onMounted, onBeforeUnmount, watch, unref, type MaybeRef } from 'vue'
import {
  isObjectEventRelevant,
  isObjectsListEvent,
  type ObjectChangedPayload
} from 'shared/types/objectRealtime'

type SocketService = (typeof import('services/socket.service'))['socketService']

let socketServicePromise: Promise<SocketService> | null = null

function loadSocketService(): Promise<SocketService> {
  if (!socketServicePromise) {
    socketServicePromise = import('services/socket.service').then(module => module.socketService)
  }
  return socketServicePromise
}

function normalizeId(value: unknown): number | null {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// ============================================
// КОАЛЕСЦЕНЦИЯ СОБЫТИЙ (дебаунс)
// ============================================

export interface EventCoalescer<T> {
  /** Добавить событие в буфер; сбросит таймер и вызовет onFlush один раз через delayMs */
  push(event: T): void
  /** Немедленно обработать накопленные события */
  flush(): void
  /** Отменить таймер и очистить буфер (например, при размонтировании) */
  cancel(): void
  /** Сколько событий в буфере */
  pending(): number
}

export function createEventCoalescer<T>(options: {
  delayMs: number
  onFlush: (events: T[]) => void
}): EventCoalescer<T> {
  const delayMs = Math.max(0, Number(options.delayMs) || 0)
  let timer: ReturnType<typeof setTimeout> | null = null
  let buffer: T[] = []

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  const flush = () => {
    clearTimer()
    if (buffer.length === 0) return
    const events = buffer
    buffer = []
    options.onFlush(events)
  }

  return {
    push(event: T) {
      buffer.push(event)
      clearTimer()
      timer = setTimeout(flush, delayMs)
    },
    flush,
    cancel() {
      clearTimer()
      buffer = []
    },
    pending() {
      return buffer.length
    }
  }
}

// ============================================
// СТРАНИЦА ОБЪЕКТА
// ============================================

export interface UseObjectRealtimeOptions {
  /** Текущий объект (id из route.params.id) */
  objectId: MaybeRef<number | null | undefined>
  /** Организация текущего объекта (для сводного режима ?view=all) */
  groupId?: MaybeRef<number | null | undefined>
  /** Вызывается один раз на серию событий (дебаунс) */
  onChanged: (payload: ObjectChangedPayload | null) => void
  debounceMs?: number
}

const OBJECT_DEBOUNCE_MS = 250

/**
 * Подписка на изменения текущего объекта и его организации.
 * Автоматически переподписывается при смене объекта или привязке/отвязке группы,
 * снимает подписку при размонтировании страницы.
 */
export function useObjectRealtime(options: UseObjectRealtimeOptions): void {
  if (!process.client) return

  const coalescer = createEventCoalescer<ObjectChangedPayload>({
    delayMs: options.debounceMs ?? OBJECT_DEBOUNCE_MS,
    onFlush: events => options.onChanged(events[events.length - 1] ?? null)
  })

  let socketService: SocketService | null = null
  let currentObjectId: number | null = null
  let currentGroupId: number | null = null
  let disposed = false

  const onObjectChanged = (payload: ObjectChangedPayload) => {
    if (!isObjectEventRelevant(payload, { objectId: currentObjectId, groupId: currentGroupId })) return
    coalescer.push(payload)
  }

  const syncRooms = () => {
    if (disposed) return

    const nextObjectId = normalizeId(unref(options.objectId))
    const nextGroupId = normalizeId(unref(options.groupId))

    if (nextObjectId === currentObjectId && nextGroupId === currentGroupId) return

    if (!socketService) {
      currentObjectId = nextObjectId
      currentGroupId = nextGroupId
      return
    }

    if (currentObjectId !== null) {
      socketService.unsubscribeFromObject(currentObjectId)
    }

    currentObjectId = nextObjectId
    currentGroupId = nextGroupId

    if (nextObjectId !== null) {
      socketService.subscribeToObject(nextObjectId, nextGroupId)
    }
  }

  const resubscribeCurrent = () => {
    if (!socketService || currentObjectId === null) return
    // subscribeToObject идемпотентен по паре (objectId, groupId), но после
    // реконнекта socketService сам восстанавливает подписки — здесь достаточно
    // убедиться, что текущая пара актуальна.
    socketService.subscribeToObject(currentObjectId, currentGroupId)
  }

  onMounted(async () => {
    try {
      socketService = await loadSocketService()
      if (disposed) return

      socketService.on('object:changed', onObjectChanged)

      if (currentObjectId !== null) {
        // watch успел зафиксировать id до загрузки сервиса — подписываемся
        resubscribeCurrent()
      } else {
        // id ещё не зафиксированы — syncRooms прочитает их и подпишет
        syncRooms()
      }
    } catch (error) {
      console.error('[ObjectRealtime] ❌ Не удалось подключить realtime:', error)
    }
  })

  watch(
    () => [normalizeId(unref(options.objectId)), normalizeId(unref(options.groupId))],
    syncRooms
  )

  onBeforeUnmount(() => {
    disposed = true
    coalescer.cancel()

    if (!socketService) return
    socketService.off('object:changed', onObjectChanged)
    if (currentObjectId !== null) {
      socketService.unsubscribeFromObject(currentObjectId)
    }
  })
}

// ============================================
// СПИСОК ОБЪЕКТОВ (/cabinet/objects)
// ============================================

export interface UseObjectsListRealtimeOptions {
  /** Вызывается один раз на серию событий (дебаунс) */
  onChanged: (payload: ObjectChangedPayload | null) => void
  debounceMs?: number
}

/**
 * Список объектов показывает финансы/статусы/организацию по всем объектам,
 * поэтому подписывается на комнату objects:list (получает все события).
 * Дебаунс больше, чем у страницы объекта: GET /api/objects тяжелее
 * (агрегаты по договорам, актам, счетам и материалам).
 */
const OBJECTS_LIST_DEBOUNCE_MS = 400

export function useObjectsListRealtime(options: UseObjectsListRealtimeOptions): void {
  if (!process.client) return

  const coalescer = createEventCoalescer<ObjectChangedPayload>({
    delayMs: options.debounceMs ?? OBJECTS_LIST_DEBOUNCE_MS,
    onFlush: events => options.onChanged(events[events.length - 1] ?? null)
  })

  let socketService: SocketService | null = null
  let disposed = false

  const onObjectChanged = (payload: unknown) => {
    if (!isObjectsListEvent(payload)) return
    coalescer.push(payload)
  }

  onMounted(async () => {
    try {
      socketService = await loadSocketService()
      if (disposed) return

      socketService.on('object:changed', onObjectChanged)
      socketService.subscribeToObjectsList()
    } catch (error) {
      console.error('[ObjectsListRealtime] ❌ Не удалось подключить realtime:', error)
    }
  })

  onBeforeUnmount(() => {
    disposed = true
    coalescer.cancel()

    if (!socketService) return
    socketService.off('object:changed', onObjectChanged)
    socketService.unsubscribeFromObjectsList()
  })
}
