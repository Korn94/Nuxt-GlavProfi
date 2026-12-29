// shared/types/boardSettings.ts
/**
 * ⚙️ Индивидуальные настройки доски задач (таблица `boards`, колонка `settings`).
 *
 * Единый источник истины для:
 * - эффективных настроек (`BoardSettings`) — то, что приходит в `BoardDto.settings`;
 * - патча изменений (`BoardSettingsPatch`) — тело `PUT /api/boards/:id/settings`
 *   и содержимое `boards.settings` (там храним только ОТЛИЧИЯ от дефолтов).
 *
 * ⚠️ При добавлении новой настройки обновлять нужно ТОЛЬКО реестр:
 * - эту схему (`BoardSettingsSchema` + `BoardSettingsPatchSchema`);
 * - дефолты и список тумблеров в `shared/constants/boardSettings.ts`;
 * - normalize/diff/apply в `shared/utils/boardSettings.ts`.
 * Миграции БД не нужны: у существующих досок ключа нет,
 * слияние с дефолтами подставит значение автоматически.
 *
 * 🔮 Сейчас все настройки — ЗАГЛУШКИ (см. `BOARD_SETTINGS_TOGGLES`: `stub: true`):
 * значения сохраняются, но на поведение доски и уведомления ещё не влияют.
 * Задел на будущее:
 * - персональные уведомления по доске → `user_notification_prefs` (scope `board:<id>`);
 * - подписчики доски → таблица `board_subscribers` + провайдер аудитории досок.
 *
 * Импорт:
 *   import { BoardSettingsSchema, type BoardSettings } from 'shared/types/boardSettings'
 */
import { z } from 'zod'

// ============================================
// 🗂️ СЕКЦИИ НАСТРОЕК
// ============================================

/** Идентификаторы секций панели настроек доски */
export const BOARD_SETTINGS_SECTION_IDS = ['notifications', 'subscriptions', 'behavior'] as const
export const BoardSettingsSectionIdSchema = z.enum(BOARD_SETTINGS_SECTION_IDS)
export type BoardSettingsSectionId = z.infer<typeof BoardSettingsSectionIdSchema>

// ============================================
// 🔔 УВЕДОМЛЕНИЯ ПО ДОСКЕ (заглушка)
// ============================================

export const BoardNotificationsSettingsSchema = z.object({
  /** Уведомлять о назначении задачи на доске */
  onAssign: z.boolean(),
  /** Уведомлять о новых комментариях к задачам доски */
  onComment: z.boolean(),
  /** Уведомлять об изменении срока задачи */
  onDueChange: z.boolean(),
  /** Уведомлять о завершении задачи */
  onComplete: z.boolean(),
  /** Уведомлять об удалении задачи */
  onDelete: z.boolean(),
})

// ============================================
// 👥 ПОДПИСКИ НА ДОСКУ (заглушка)
// ============================================

export const BoardSubscriptionsSettingsSchema = z.object({
  /** Автор задачи автоматически становится подписчиком доски */
  autoSubscribeCreator: z.boolean(),
  /** Слать события доски её подписчикам (помимо исполнителей и автора) */
  notifySubscribers: z.boolean(),
})

// ============================================
// 🧭 ПОВЕДЕНИЕ ДОСКИ (заглушка)
// ============================================

export const BoardBehaviorSettingsSchema = z.object({
  /** Скрывать завершённые задачи (колонки типа `done`) */
  hideCompleted: z.boolean(),
  /** Компактные карточки задач */
  compactCards: z.boolean(),
  /** Показывать подзадачи на карточке задачи */
  showSubtasksOnCard: z.boolean(),
  /** Завершённые задачи опускать в конец колонки */
  moveCompletedToLast: z.boolean(),
})

// ============================================
// 📦 ПОЛНЫЕ НАСТРОЙКИ (эффективные)
// ============================================

/**
 * Эффективные настройки доски = дефолты + валидные переопределения.
 * 🔮 Новые секции добавляются сюда.
 */
export const BoardSettingsSchema = z.object({
  notifications: BoardNotificationsSettingsSchema,
  subscriptions: BoardSubscriptionsSettingsSchema,
  behavior: BoardBehaviorSettingsSchema,
})
export type BoardSettings = z.infer<typeof BoardSettingsSchema>

// ============================================
// 🩹 ПАТЧ (тело PUT /api/boards/:id/settings)
// ============================================

/**
 * Семантика патча (как у персональных настроек):
 * - ключа нет (undefined) — не менять;
 * - null у ключа или у всей секции — сбросить к дефолту;
 * - валидное значение — установить.
 */
export const BoardNotificationsSettingsPatchSchema = z.object({
  onAssign: z.boolean().nullish(),
  onComment: z.boolean().nullish(),
  onDueChange: z.boolean().nullish(),
  onComplete: z.boolean().nullish(),
  onDelete: z.boolean().nullish(),
})

export const BoardSubscriptionsSettingsPatchSchema = z.object({
  autoSubscribeCreator: z.boolean().nullish(),
  notifySubscribers: z.boolean().nullish(),
})

export const BoardBehaviorSettingsPatchSchema = z.object({
  hideCompleted: z.boolean().nullish(),
  compactCards: z.boolean().nullish(),
  showSubtasksOnCard: z.boolean().nullish(),
  moveCompletedToLast: z.boolean().nullish(),
})

/** Глубоко частичный патч настроек доски (неизвестные ключи zod отбрасывает) */
export const BoardSettingsPatchSchema = z.object({
  notifications: BoardNotificationsSettingsPatchSchema.nullish(),
  subscriptions: BoardSubscriptionsSettingsPatchSchema.nullish(),
  behavior: BoardBehaviorSettingsPatchSchema.nullish(),
})
export type BoardSettingsPatch = z.infer<typeof BoardSettingsPatchSchema>

/** Тело PUT /api/boards/:id/settings */
export type BoardSettingsUpdateInput = BoardSettingsPatch
