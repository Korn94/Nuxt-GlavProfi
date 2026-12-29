// server/services/notifications/channels/types.ts
/**
 * 📡 Каналы доставки уведомлений (абстракция над способом «донести» запись до человека).
 *
 * Модель: уведомление ВСЕГДА сохраняется в `user_notifications` (это источник истины
 * и для ленты, и для счётчика непрочитанных), а каналы лишь доставляют его
 * дополнительно/мгновенно:
 * - `socket` — пуш в комнату `user:{id}` (сейчас единственный включённый канал);
 * - `email` / `push` — задел: добавляются в `NOTIFICATION_CHANNELS` и реализуют
 *   этот же интерфейс, без изменений в местах создания уведомлений.
 *
 * Ошибка канала НЕ должна ломать создание уведомления: `dispatchNotification`
 * ловит исключения по каждому каналу отдельно.
 */
import type { NotificationDto } from 'shared/types/notifications'

/** Известные каналы доставки (порядок = порядок обхода) */
export const NOTIFICATION_CHANNEL_IDS = ['socket', 'email', 'push'] as const
export type NotificationChannelId = (typeof NOTIFICATION_CHANNEL_IDS)[number]

/** Что доставляем */
export interface NotificationDeliveryContext {
  userId: number
  item: NotificationDto
  /**
   * true — уведомление не новое, а обновлённое анти-спам склейкой
   * (тот же id, новый текст/время): клиент заменяет запись и не увеличивает счётчик.
   */
  updated?: boolean
}

/** Канал доставки */
export interface NotificationChannel {
  id: NotificationChannelId
  /** Канал настроен/включён (email без SMTP-конфига — false, и его не трогаем) */
  isEnabled(): boolean
  /** Доставить (реализация сама решает, как; ошибки пробрасываются в dispatch) */
  deliver(context: NotificationDeliveryContext): Promise<void> | void
}
