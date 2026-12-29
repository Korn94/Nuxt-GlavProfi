// server/services/notifications/channels/socket.ts
/**
 * 🔌 Socket-канал доставки уведомлений (Socket.IO).
 *
 * Комнаты `user:{id}` уже существуют (server/socket/utils.ts → joinStandardRooms),
 * поэтому пуш — один emit в комнату получателя. Если сокет-сервер не поднят
 * (скрипты/SSR/тесты) — молча выходим: уведомление всё равно сохранено в БД,
 * клиент увидит его при следующем опросе счётчика.
 */
import { getIO } from '../../../socket/common'
import { getUserRoomName } from '../../../socket/utils'
import type { NotificationDto } from 'shared/types/notifications'
import type { NotificationChannel, NotificationDeliveryContext } from './types'

/** Событие сокета: у пользователя появилось новое уведомление (или обновилось склеенное) */
export const NOTIFICATION_SOCKET_EVENT = 'notification:new'

/** Отправить уведомление в комнату пользователя */
export function emitNotificationCreated(
  userId: number,
  item: NotificationDto,
  updated = false
): void {
  try {
    const io = getIO()
    if (!io) return
    io.to(getUserRoomName(userId)).emit(NOTIFICATION_SOCKET_EVENT, { item, updated })
  } catch (error) {
    console.warn('[Notifications] ⚠️ Не удалось отправить socket-событие:', error)
  }
}

/** Канал «socket»: мгновенная доставка в открытые вкладки кабинета */
export function createSocketChannel(): NotificationChannel {
  return {
    id: 'socket',
    isEnabled: () => true,
    deliver(context: NotificationDeliveryContext): void {
      emitNotificationCreated(context.userId, context.item, Boolean(context.updated))
    }
  }
}
