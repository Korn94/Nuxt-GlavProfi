// server/services/notifications/channels/index.ts
/**
 * 📡 Реестр каналов доставки уведомлений и единая точка отправки.
 *
 * Как добавить канал (email/push): реализовать `NotificationChannel`
 * в этом каталоге и добавить фабрику в `NOTIFICATION_CHANNELS` — места
 * создания уведомлений (`createForUsers`, продюсеры) не меняются.
 */
import { createSocketChannel } from './socket'
import type { NotificationChannel, NotificationDeliveryContext } from './types'

/** Включённые каналы доставки (порядок = порядок обхода) */
export const NOTIFICATION_CHANNELS: NotificationChannel[] = [createSocketChannel()]

/**
 * Доставить уведомление получателю по всем включённым каналам.
 * Ошибка одного канала логируется и не мешает остальным (и не ломает мутацию).
 */
export async function dispatchNotification(context: NotificationDeliveryContext): Promise<void> {
  for (const channel of NOTIFICATION_CHANNELS) {
    try {
      if (!channel.isEnabled()) continue
      await channel.deliver(context)
    } catch (error) {
      console.warn(`[Notifications] ⚠️ Канал «${channel.id}» не доставил уведомление:`, error)
    }
  }
}

export { emitNotificationCreated, NOTIFICATION_SOCKET_EVENT, createSocketChannel } from './socket'
export type {
  NotificationChannel,
  NotificationChannelId,
  NotificationDeliveryContext
} from './types'
export { NOTIFICATION_CHANNEL_IDS } from './types'
