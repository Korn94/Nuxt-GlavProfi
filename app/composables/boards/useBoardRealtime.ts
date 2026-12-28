// app/composables/boards/useBoardRealtime.ts
/**
 * Realtime доски задач (v2): подписка на комнату `board:{id}` и событие `board:changed`.
 *
 * Стратегия «инвалидация → перезапрос» (как у объектов, см. shared/types/boards.ts):
 * сервер присылает только { boardId, entity, action }, клиент дебаунсит серию событий
 * и один раз перечитывает нужные GET-эндпоинты (права проверяет сервер).
 *
 * socket.service грузится динамически (import()), чтобы не тянуть socket.io-client
 * в статический граф страницы — тот же приём, что в stores/socket/index.ts.
 */
import { onMounted, onBeforeUnmount, watch, unref, type MaybeRef } from 'vue'
import {
  isBoardChangedPayload,
  type BoardChangedPayload
} from 'shared/types/boards'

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

export interface UseBoardRealtimeOptions {
  /** Текущая доска (id из route/состояния) */
  boardId: MaybeRef<number | null | undefined>
  /** Вызывается один раз на серию событий (после дебаунса) */
  onChanged: (payload: BoardChangedPayload) => void
  /** Задержка дебаунса, мс (по умолчанию 250) */
  debounceMs?: number
}

const BOARD_DEBOUNCE_MS = 250

/**
 * Подписка на изменения текущей доски.
 * Автоматически переподписывается при смене доски и снимает подписку при размонтировании.
 */
export function useBoardRealtime(options: UseBoardRealtimeOptions): void {
  if (!process.client) return

  const delayMs = Math.max(0, Number(options.debounceMs ?? BOARD_DEBOUNCE_MS) || 0)

  let timer: ReturnType<typeof setTimeout> | null = null
  let buffered: BoardChangedPayload | null = null
  let socketService: SocketService | null = null
  let currentBoardId: number | null = null
  let disposed = false

  const flush = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    const payload = buffered
    buffered = null
    if (payload) options.onChanged(payload)
  }

  const onBoardChanged = (raw: unknown) => {
    if (!isBoardChangedPayload(raw)) return
    if (currentBoardId !== null && raw.boardId !== currentBoardId) return
    buffered = raw
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, delayMs)
  }

  /** Переподписка после (пере)подключения сокета: subscribeToBoard не ставит подписку в очередь */
  const onConnected = () => {
    if (disposed || currentBoardId === null) return
    socketService?.subscribeToBoard(currentBoardId)
  }

  const syncRoom = () => {
    if (disposed) return

    const nextBoardId = normalizeId(unref(options.boardId))
    if (nextBoardId === currentBoardId) return

    if (socketService && currentBoardId !== null) {
      socketService.unsubscribeFromBoard(currentBoardId)
    }

    currentBoardId = nextBoardId

    if (socketService && nextBoardId !== null) {
      socketService.subscribeToBoard(nextBoardId)
    }
  }

  onMounted(async () => {
    try {
      socketService = await loadSocketService()
      if (disposed) return

      socketService.on('board:changed', onBoardChanged)
      socketService.on('connect', onConnected)
      syncRoom()

      if (currentBoardId !== null) {
        socketService.subscribeToBoard(currentBoardId)
      }
    } catch (error) {
      console.error('[BoardRealtime] ❌ Не удалось подключить realtime:', error)
    }
  })

  watch(() => normalizeId(unref(options.boardId)), syncRoom)

  onBeforeUnmount(() => {
    disposed = true
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    buffered = null

    if (!socketService) return
    socketService.off('board:changed', onBoardChanged)
    socketService.off('connect', onConnected)
    if (currentBoardId !== null) {
      socketService.unsubscribeFromBoard(currentBoardId)
    }
  })
}
