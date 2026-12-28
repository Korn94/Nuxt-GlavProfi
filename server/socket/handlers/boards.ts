// server/socket/handlers/boards.ts
/**
 * Realtime досок задач: одно событие `board:changed` на доску.
 *
 * Стратегия «инвалидация → перезапрос» (см. shared/types/boards.ts):
 * сервер не рассылает данные, а сообщает «что и по какой доске изменилось».
 * Клиент (app/composables/boards/useBoardRealtime.ts) дебаунсит события
 * и перечитывает GET-эндпоинты — права и состав данных проверяет сервер.
 *
 * Комнаты: `board:{id}`. Подписка — через socket-событие `join`
 * с ACL-проверкой (server/socket/index.ts → canUserJoinBoard).
 */
import type { Server } from 'socket.io'
import { getIO } from '../common'
import { socketLog } from '../logger'
import { getBoardRoomName, type BoardChangedPayload } from 'shared/types/boards'

/**
 * Отправить `board:changed` всем, кто подписан на комнату доски.
 *
 * Безопасно вызывать всегда: если Socket.IO ещё не поднят (SSR, тесты,
 * ранний вызов) — просто ничего не делает.
 *
 * @param payload  что изменилось (boardId + entity + action)
 * @param io       инстанс Socket.IO (по умолчанию — глобальный singleton)
 */
export function notifyBoardChanged(
  payload: BoardChangedPayload,
  io: Server | null = getIO()
): void {
  if (!io) return

  const boardId = Number(payload?.boardId)
  if (!Number.isInteger(boardId) || boardId <= 0) return

  const roomName = getBoardRoomName(boardId)
  io.to(roomName).emit('board:changed', {
    boardId,
    entity: payload.entity,
    action: payload.action
  } satisfies BoardChangedPayload)

  socketLog(`[BoardSocket] 📡 board:changed → ${roomName} (${payload.entity}:${payload.action})`)
}
