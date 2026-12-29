// server/services/notifications/emit.ts
/**
 * Realtime-доставка новых уведомлений через Socket.IO.
 *
 * Комнаты user:{id} уже существуют (server/socket/utils.ts → joinStandardRooms),
 * поэтому пуш — один emit в комнату получателя. Если сокет-сервер не поднят
 * (скрипты/SSR/тесты) — молча выходим: уведомление всё равно сохранено в БД,
 * клиент увидит его при следующем опросе счётчика.
 */
import { getIO } from '../../socket/common'
import { getUserRoomName } from '../../socket/utils'
import type { NotificationDto } from 'shared/types/notifications'

/** Событие сокета: у пользователя появилось новое уведомление */
export const NOTIFICATION_SOCKET_EVENT = 'notification:new'

/** Отправить новое уведомление в комнату пользователя */
export function emitNotificationCreated(userId: number, item: NotificationDto): void {
  try {
    const io = getIO()
    if (!io) return
    io.to(getUserRoomName(userId)).emit(NOTIFICATION_SOCKET_EVENT, { item })
  } catch (error) {
    console.warn('[Notifications] ⚠️ Не удалось отправить socket-событие:', error)
  }
}
