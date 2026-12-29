<!-- app/components/pages/Cabinet/settings/personal/index.vue -->
<template>
  <div class="personal-settings-page">
    <div class="personal-settings-page__content">
      <!-- 💾 Индикатор сохранения (заголовок раздела — в общем shell настроек) -->
      <Transition name="fade">
        <span v-if="settingsStore.isSaving" class="saving-indicator">
          <Icon name="mdi:sync" size="14" class="spin" />
          Сохранение…
        </span>
      </Transition>

      <!-- 🎨 Цветовая тема -->
      <section class="settings-card">
        <header class="settings-card__head">
          <span class="settings-card__icon">
            <Icon name="mdi:theme-light-dark" size="20" />
          </span>
          <div>
            <h2 class="settings-card__title">Цветовая тема</h2>
            <p class="settings-card__hint">
              Тема CRM-кабинета. Кабинет партнёра переключается отдельно в его боковом меню.
            </p>
          </div>
        </header>

        <div class="theme-options">
          <button
            v-for="option in themeOptions"
            :key="option.value"
            type="button"
            class="theme-option"
            :class="{ 'theme-option--active': settingsStore.theme.cabinet === option.value }"
            :disabled="settingsStore.isSaving"
            @click="selectCabinetTheme(option.value)"
          >
            <Icon :name="option.icon" size="18" />
            <span>{{ option.label }}</span>
            <Icon
              v-if="settingsStore.theme.cabinet === option.value"
              name="mdi:check-circle"
              size="16"
              class="theme-option__check"
            />
          </button>
        </div>
      </section>

      <!-- 🔔 Уведомления о статусах пользователей -->
      <section class="settings-card">
        <header class="settings-card__head">
          <span class="settings-card__icon">
            <Icon name="mdi:bell-ring-outline" size="20" />
          </span>
          <div>
            <h2 class="settings-card__title">Уведомления о статусах пользователей</h2>
            <p class="settings-card__hint">
              Всплывающие уведомления, когда коллеги заходят в сеть, выходят или уходят в AFK.
            </p>
          </div>
        </header>

        <div class="settings-rows">
          <label class="settings-row">
            <span class="settings-row__label">Показывать уведомления о статусах</span>
            <span class="toggle">
              <input
                type="checkbox"
                :checked="userStatus.enabled"
                :disabled="settingsStore.isSaving"
                @change="onFlagChange('enabled', $event)"
              >
              <span class="toggle__slider" />
            </span>
          </label>

          <label class="settings-row" :class="{ 'settings-row--disabled': !userStatus.enabled }">
            <span class="settings-row__label">Вход в сеть (online)</span>
            <span class="toggle">
              <input
                type="checkbox"
                :checked="userStatus.showOnline"
                :disabled="settingsStore.isSaving || !userStatus.enabled"
                @change="onFlagChange('showOnline', $event)"
              >
              <span class="toggle__slider" />
            </span>
          </label>

          <label class="settings-row" :class="{ 'settings-row--disabled': !userStatus.enabled }">
            <span class="settings-row__label">Выход из сети (offline)</span>
            <span class="toggle">
              <input
                type="checkbox"
                :checked="userStatus.showOffline"
                :disabled="settingsStore.isSaving || !userStatus.enabled"
                @change="onFlagChange('showOffline', $event)"
              >
              <span class="toggle__slider" />
            </span>
          </label>

          <label class="settings-row" :class="{ 'settings-row--disabled': !userStatus.enabled }">
            <span class="settings-row__label">Отсутствие (AFK)</span>
            <span class="toggle">
              <input
                type="checkbox"
                :checked="userStatus.showAFK"
                :disabled="settingsStore.isSaving || !userStatus.enabled"
                @change="onFlagChange('showAFK', $event)"
              >
              <span class="toggle__slider" />
            </span>
          </label>

          <label class="settings-row" :class="{ 'settings-row--disabled': !userStatus.enabled }">
            <span class="settings-row__label">Звук уведомления</span>
            <span class="toggle">
              <input
                type="checkbox"
                :checked="userStatus.soundEnabled"
                :disabled="settingsStore.isSaving || !userStatus.enabled"
                @change="onFlagChange('soundEnabled', $event)"
              >
              <span class="toggle__slider" />
            </span>
          </label>

          <label class="settings-row" :class="{ 'settings-row--disabled': !userStatus.enabled }">
            <span class="settings-row__label">Длительность показа</span>
            <select
              class="settings-select"
              :value="userStatus.duration"
              :disabled="settingsStore.isSaving || !userStatus.enabled"
              @change="onDurationChange"
            >
              <option v-for="opt in durationOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </label>
        </div>
      </section>

      <!-- 🔔 Уведомления кабинета (центр уведомлений) -->
      <section class="settings-card">
        <header class="settings-card__head">
          <span class="settings-card__icon">
            <Icon name="mdi:bell-cog-outline" size="20" />
          </span>
          <div>
            <h2 class="settings-card__title">Уведомления кабинета</h2>
            <p class="settings-card__hint">
              Какие события попадают в колокольчик и раздел «Уведомления». Выключенный тип
              не создаётся вовсе — ни в ленте, ни в счётчике непрочитанных.
            </p>
          </div>
        </header>

        <div class="settings-rows">
          <div v-if="prefsApi.loading.value && cabinetNotificationTypes.length === 0" class="settings-row">
            <span class="settings-row__label">Загрузка настроек…</span>
          </div>
          <label v-for="item in cabinetNotificationTypes" :key="item.id" class="settings-row">
            <span class="settings-row__label settings-row__label--with-icon">
              <Icon :name="item.icon" size="14" class="settings-row__icon" />
              {{ item.label }}
              <span class="settings-row__group">{{ item.groupLabel }}</span>
            </span>
            <span class="toggle">
              <input
                type="checkbox"
                :checked="prefsApi.isEnabled(item.category, item.id)"
                :disabled="prefsApi.isSaving(item.category, item.id)"
                @change="onCabinetNotificationToggle(item.category, item.id, $event)"
              >
              <span class="toggle__slider" />
            </span>
          </label>
        </div>
      </section>

      <!-- 🔔 Подписки на доски (колокольчик в шапке доски) -->
      <section class="settings-card">
        <header class="settings-card__head">
          <span class="settings-card__icon">
            <Icon name="mdi:bell-plus-outline" size="20" />
          </span>
          <div>
            <h2 class="settings-card__title">Подписки на доски</h2>
            <p class="settings-card__hint">
              Доски, за событиями которых вы следите (колокольчик в шапке доски): комментарии,
              завершение и возврат задач, смена сроков. Назначение задачи и авторство приходят
              всегда — независимо от подписки.
            </p>
          </div>
        </header>

        <div class="settings-rows">
          <div
            v-if="!subsApi.loaded.value && subsApi.items.value.length === 0"
            class="settings-row"
          >
            <span class="settings-row__label">Загрузка подписок…</span>
          </div>

          <div v-else-if="subsApi.items.value.length === 0" class="settings-row">
            <span class="settings-row__label">
              Вы пока не подписаны ни на одну доску — откройте доску и нажмите колокольчик в её
              шапке.
            </span>
          </div>

          <div v-for="board in subsApi.items.value" :key="board.boardId" class="subscription-item">
            <div class="subscription-item__row">
              <span class="settings-row__label settings-row__label--with-icon">
                <Icon name="mdi:view-column-outline" size="14" class="settings-row__icon" />
                <NuxtLink class="subscription-item__link" :to="subsApi.boardLink(board)">
                  {{ board.boardName }}
                </NuxtLink>
                <span v-if="board.folderName" class="settings-row__group">
                  {{ board.folderName }}
                </span>
              </span>
              <div class="subscription-item__actions">
                <button
                  type="button"
                  class="crm-btn crm-btn--ghost crm-btn--sm"
                  :disabled="subsApi.savingBoardId.value === board.boardId"
                  @click="toggleBoardTuning(board.boardId)"
                >
                  <Icon
                    :name="
                      expandedBoardId === board.boardId ? 'mdi:chevron-up' : 'mdi:settings-outline'
                    "
                    size="14"
                  />
                  Настроить
                </button>
                <button
                  type="button"
                  class="crm-btn crm-btn--ghost crm-btn--sm"
                  :disabled="subsApi.savingBoardId.value === board.boardId"
                  @click="onUnsubscribeBoard(board)"
                >
                  <Icon name="mdi:bell-off-outline" size="14" />
                  Отписаться
                </button>
              </div>
            </div>

            <!-- Тонкая настройка типов по доске: scope board:<id> в user_notification_prefs -->
            <div v-if="expandedBoardId === board.boardId" class="subscription-item__tuning">
              <label v-for="item in boardTypes" :key="item.id" class="settings-row">
                <span class="settings-row__label settings-row__label--with-icon">
                  <Icon :name="item.icon" size="14" class="settings-row__icon" />
                  {{ item.label }}
                </span>
                <span class="toggle">
                  <input
                    type="checkbox"
                    :checked="prefsApi.isEnabled(item.category, item.id, boardScope(board.boardId))"
                    :disabled="
                      prefsApi.isSaving(item.category, item.id, boardScope(board.boardId))
                    "
                    @change="onBoardTypeToggle(board.boardId, item, $event)"
                  >
                  <span class="toggle__slider" />
                </span>
              </label>
            </div>
          </div>
        </div>
      </section>

      <!-- 🎯 Подписки на задачи (колокольчик в карточке задачи) -->
      <section class="settings-card">
        <header class="settings-card__head">
          <span class="settings-card__icon">
            <Icon name="mdi:bell-check-outline" size="20" />
          </span>
          <div>
            <h2 class="settings-card__title">Подписки на задачи</h2>
            <p class="settings-card__hint">
              Задачи, за которыми вы следите (колокольчик в карточке задачи): комментарии, смена
              срока, завершение и возврат. Назначение на задачу приходит всегда — независимо от
              подписки.
            </p>
          </div>
        </header>

        <div class="settings-rows">
          <div
            v-if="!tasksApi.loaded.value && tasksApi.items.value.length === 0"
            class="settings-row"
          >
            <span class="settings-row__label">Загрузка подписок…</span>
          </div>

          <div v-else-if="tasksApi.items.value.length === 0" class="settings-row">
            <span class="settings-row__label">
              Вы не следите ни за одной задачей — откройте задачу на доске и нажмите «Следить».
            </span>
          </div>

          <div v-for="task in tasksApi.items.value" :key="task.taskId" class="subscription-item">
            <div class="subscription-item__row">
              <span class="settings-row__label settings-row__label--with-icon">
                <Icon
                  name="mdi:checkbox-marked-circle-outline"
                  size="14"
                  class="settings-row__icon"
                />
                <NuxtLink class="subscription-item__link" :to="tasksApi.taskLink(task)">
                  {{ task.taskTitle }}
                </NuxtLink>
                <span v-if="task.boardName" class="settings-row__group">
                  {{ task.boardName }}
                </span>
              </span>
              <div class="subscription-item__actions">
                <button
                  type="button"
                  class="crm-btn crm-btn--ghost crm-btn--sm"
                  :disabled="tasksApi.savingTaskId.value === task.taskId"
                  @click="toggleTaskTuning(task.taskId)"
                >
                  <Icon
                    :name="
                      expandedTaskId === task.taskId ? 'mdi:chevron-up' : 'mdi:settings-outline'
                    "
                    size="14"
                  />
                  Настроить
                </button>
                <button
                  type="button"
                  class="crm-btn crm-btn--ghost crm-btn--sm"
                  :disabled="tasksApi.savingTaskId.value === task.taskId"
                  @click="onUnsubscribeTask(task)"
                >
                  <Icon name="mdi:bell-off-outline" size="14" />
                  Отписаться
                </button>
              </div>
            </div>

            <!-- Тонкая настройка типов по задаче: scope task:<id> в user_notification_prefs -->
            <div v-if="expandedTaskId === task.taskId" class="subscription-item__tuning">
              <label v-for="item in boardTypes" :key="item.id" class="settings-row">
                <span class="settings-row__label settings-row__label--with-icon">
                  <Icon :name="item.icon" size="14" class="settings-row__icon" />
                  {{ item.label }}
                </span>
                <span class="toggle">
                  <input
                    type="checkbox"
                    :checked="
                      prefsApi.isEnabled(
                        item.category,
                        item.id,
                        taskScope(task.taskId),
                        task.boardId
                      )
                    "
                    :disabled="prefsApi.isSaving(item.category, item.id, taskScope(task.taskId))"
                    @change="onTaskTypeToggle(task, item, $event)"
                  >
                  <span class="toggle__slider" />
                </span>
              </label>
            </div>
          </div>
        </div>
      </section>

      <!-- ♻️ Сброс к значениям по умолчанию -->
      <section class="settings-card">
        <header class="settings-card__head">
          <span class="settings-card__icon settings-card__icon--muted">
            <Icon name="mdi:restore" size="20" />
          </span>
          <div>
            <h2 class="settings-card__title">Сброс настроек</h2>
            <p class="settings-card__hint">
              Вернуть тему и уведомления к значениям по умолчанию.
            </p>
          </div>
        </header>
        <div class="settings-actions">
          <button
            type="button"
            class="crm-btn crm-btn--ghost crm-btn--sm"
            :disabled="!settingsStore.hasSaved || settingsStore.isSaving"
            @click="handleReset"
          >
            <Icon name="mdi:restore" size="14" />
            Сбросить к умолчанию
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUserSettingsStore } from 'stores/settings/userSettings'
import { useNotifications } from '~/composables/useNotifications'
import { usePermissions } from '~/composables/usePermissions'
import { useNotificationPrefs } from '~/composables/notifications/useNotificationPrefs'
import { useBoardSubscriptions } from '~/composables/boards/useBoardSubscriptions'
import { useTaskSubscriptions } from '~/composables/boards/useTaskSubscriptions'
import {
  getToggleableNotificationTypes,
  type NotificationCategory
} from 'shared/constants/notifications'
import type {
  BoardSubscriptionDto,
  BoardTaskSubscriptionDto
} from 'shared/types/boardSubscriptions'
import type { UserThemeMode, UserStatusNotificationsPatch } from 'shared/types/userSettings'

const settingsStore = useUserSettingsStore()
const notifications = useNotifications()
const { can } = usePermissions()

/** Настройки центра уведомлений (категории «Доски» и «Заявки») */
const prefsApi = useNotificationPrefs()

/** Подписки на доски (колокольчик в шапке доски) */
const subsApi = useBoardSubscriptions()

/** Подписки на задачи (колокольчик в карточке задачи) */
const tasksApi = useTaskSubscriptions()

/** Развёрнутая доска: тонкая настройка типов уведомлений (scope board:<id>) */
const expandedBoardId = ref<number | null>(null)

/** Развёрнутая задача: тонкая настройка типов уведомлений (scope task:<id>) */
const expandedTaskId = ref<number | null>(null)

/** Типы уведомлений категории «Доски» для тумблеров по конкретной доске/задаче */
const boardTypes = getToggleableNotificationTypes('boards')

/** Scope настройки уведомлений для конкретной доски */
function boardScope(boardId: number): string {
  return `board:${boardId}`
}

/** Scope настройки уведомлений для конкретной задачи */
function taskScope(taskId: number): string {
  return `task:${taskId}`
}

function toggleTaskTuning(taskId: number): void {
  expandedTaskId.value = expandedTaskId.value === taskId ? null : taskId
}

function onUnsubscribeTask(task: BoardTaskSubscriptionDto): void {
  tasksApi
    .unsubscribe(task.taskId)
    .then(() => {
      if (expandedTaskId.value === task.taskId) expandedTaskId.value = null
      notifications.success(`Вы больше не следите за задачей «${task.taskTitle}»`, 'Готово')
    })
    .catch((error: any) => {
      notifications.error(error?.data?.statusMessage || 'Не удалось отписаться от задачи')
    })
}

function onTaskTypeToggle(
  task: BoardTaskSubscriptionDto,
  item: { category: NotificationCategory; id: string },
  event: Event
): void {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  prefsApi
    .setEnabled(item.category, item.id, target.checked, taskScope(task.taskId))
    .catch((error: any) => {
      notifications.error(
        error?.data?.statusMessage || 'Не удалось сохранить настройку уведомлений'
      )
      // Перечитываем, чтобы тумблер вернулся в фактическое состояние
      prefsApi.load(true).catch(() => undefined)
    })
}

function toggleBoardTuning(boardId: number): void {
  expandedBoardId.value = expandedBoardId.value === boardId ? null : boardId
}

function onUnsubscribeBoard(board: BoardSubscriptionDto): void {
  subsApi
    .unsubscribe(board.boardId)
    .then(() => {
      if (expandedBoardId.value === board.boardId) expandedBoardId.value = null
      notifications.success(`Вы отписались от доски «${board.boardName}»`, 'Готово')
    })
    .catch((error: any) => {
      notifications.error(error?.data?.statusMessage || 'Не удалось отписаться от доски')
    })
}

function onBoardTypeToggle(
  boardId: number,
  item: { category: NotificationCategory; id: string },
  event: Event
): void {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  prefsApi
    .setEnabled(item.category, item.id, target.checked, boardScope(boardId))
    .catch((error: any) => {
      notifications.error(
        error?.data?.statusMessage || 'Не удалось сохранить настройку уведомлений'
      )
      // Перечитываем, чтобы тумблер вернулся в фактическое состояние
      prefsApi.load(true).catch(() => undefined)
    })
}

const userStatus = computed(() => settingsStore.userStatusNotifications)

/** Типы уведомлений кабинета для тумблеров (только доступные пользователю разделы) */
const cabinetNotificationTypes = computed(() => {
  const boards = prefsApi
    .typesOf('boards')
    .map(item => ({ ...item, groupLabel: 'Доски' }))
  const leads = can('leads', 'view')
    ? prefsApi.typesOf('leads').map(item => ({ ...item, groupLabel: 'Заявки' }))
    : []
  return [...boards, ...leads]
})

function onCabinetNotificationToggle(
  category: NotificationCategory,
  type: string,
  event: Event
): void {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  prefsApi.setEnabled(category, type, target.checked).catch((error: any) => {
    notifications.error(
      error?.data?.statusMessage || 'Не удалось сохранить настройку уведомлений'
    )
    // Перечитываем, чтобы тумблер вернулся в фактическое состояние
    prefsApi.load(true).catch(() => undefined)
  })
}

onMounted(() => {
  prefsApi.load().catch(() => undefined)
  subsApi.load().catch(() => undefined)
  tasksApi.load().catch(() => undefined)
})

const themeOptions: Array<{ value: UserThemeMode; label: string; icon: string }> = [
  { value: 'dark', label: 'Тёмная', icon: 'mdi:weather-night' },
  { value: 'light', label: 'Светлая', icon: 'mdi:weather-sunny' },
]

const durationOptions = [
  { value: 2000, label: '2 секунды' },
  { value: 3000, label: '3 секунды' },
  { value: 5000, label: '5 секунд' },
  { value: 8000, label: '8 секунд' },
  { value: 10000, label: '10 секунд' },
]

type UserStatusFlag = 'enabled' | 'showOnline' | 'showOffline' | 'showAFK' | 'soundEnabled'

/**
 * Выбор темы: patch сам применит её оптимистично (settings → theme-сторы)
 * и сохранит в БД; при ошибке стор откатит тему обратно.
 */
function selectCabinetTheme(mode: UserThemeMode) {
  if (settingsStore.isSaving || settingsStore.theme.cabinet === mode) return
  void settingsStore.patch({ theme: { cabinet: mode } })
}

function patchUserStatus(patch: UserStatusNotificationsPatch) {
  if (settingsStore.isSaving) return
  void settingsStore.patch({ notifications: { userStatus: patch } })
}

function setUserStatusFlag(key: UserStatusFlag, value: boolean) {
  const patch: UserStatusNotificationsPatch = {}
  patch[key] = value
  patchUserStatus(patch)
}

function onFlagChange(key: UserStatusFlag, event: Event) {
  const target = event.target as HTMLInputElement | null
  if (target) setUserStatusFlag(key, target.checked)
}

function onDurationChange(event: Event) {
  const target = event.target as HTMLSelectElement | null
  if (!target) return
  const duration = Number(target.value)
  if (Number.isFinite(duration)) patchUserStatus({ duration })
}

async function handleReset() {
  if (settingsStore.isSaving || !settingsStore.hasSaved) return
  const ok = await settingsStore.reset()
  if (ok) {
    notifications.success('Настройки сброшены к значениям по умолчанию', 'Готово')
  }
}
</script>

<style lang="scss" scoped>
.personal-settings-page {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background: var(--crm-bg-base);

  &__content {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px 24px 40px;
    max-width: 860px;

    @media (max-width: 767.98px) {
      padding: 12px 16px 32px;
    }
  }
}

// ── ИНДИКАТОР СОХРАНЕНИЯ ──────────────────────────────
.saving-indicator {
  display: inline-flex;
  align-items: center;
  align-self: flex-end;
  gap: 0.375rem;
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.spin {
  animation: psp-spin 1s linear infinite;
}

@keyframes psp-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

// ── КАРТОЧКА СЕКЦИИ ───────────────────────────────────
.settings-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &__head {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  &__icon {
    width: 36px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border-radius: var(--crm-radius-md);
    background: var(--crm-accent-dim);
    color: var(--crm-accent);

    &--muted {
      background: var(--crm-bg-overlay);
      color: var(--crm-text-muted);
    }
  }

  &__title {
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__hint {
    margin: 4px 0 0;
    font-size: var(--crm-text-sm);
    line-height: 1.45;
    color: var(--crm-text-muted);
  }
}

// ── ВЫБОР ТЕМЫ ────────────────────────────────────────
.theme-options {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.theme-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  min-width: 140px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-secondary);
  font-family: var(--crm-font-sans);
  font-size: var(--crm-text-sm);
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover:not(:disabled) {
    border-color: var(--crm-border-hover);
    color: var(--crm-text-primary);
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
    color: var(--crm-accent);
  }

  &__check {
    margin-left: auto;
  }
}

// ── СТРОКИ НАСТРОЕК ───────────────────────────────────
.settings-rows {
  display: flex;
  flex-direction: column;
}

.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 0;
  border-top: 1px solid var(--crm-border);
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
  cursor: pointer;

  &:first-child {
    border-top: none;
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }

  &--disabled {
    opacity: 0.5;
    cursor: default;
  }

  &__label {
    flex: 1;
    min-width: 0;

    // Строка тумблера центра уведомлений: иконка типа + подпись + группа
    &--with-icon {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
  }

  &__icon {
    color: var(--crm-text-muted);
    flex-shrink: 0;
  }

  &__group {
    padding: 1px 6px;
    border-radius: 8px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
  }
}

// ── ПОДПИСКИ НА ДОСКИ ─────────────────────────────────
.subscription-item {
  padding: 10px 0;
  border-top: 1px solid var(--crm-border);

  &:first-child {
    border-top: none;
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  &__link {
    color: var(--crm-text-primary);
    font-weight: 500;
    text-decoration: none;

    &:hover {
      color: var(--crm-accent);
    }
  }

  &__tuning {
    display: flex;
    flex-direction: column;
    margin-top: 8px;
    padding: 8px 12px;
    border-radius: var(--crm-radius-md);
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
  }
}

.settings-select {
  padding: 6px 10px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-primary);
  font-family: var(--crm-font-sans);
  font-size: var(--crm-text-sm);
  cursor: pointer;

  &:disabled {
    cursor: default;
  }
}

// ── ТУМБЛЕР (checkbox как switch) ─────────────────────
.toggle {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;

  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;

    &:disabled {
      cursor: default;
    }
  }

  &__slider {
    position: relative;
    width: 40px;
    height: 22px;
    border-radius: 11px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    transition: var(--crm-transition);

    &::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: var(--crm-text-secondary);
      transition: var(--crm-transition);
    }
  }

  input:checked + &__slider {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);

    &::after {
      transform: translateX(18px);
      background: var(--crm-accent);
    }
  }

  input:disabled + &__slider {
    opacity: 0.6;
  }
}

// ── ДЕЙСТВИЯ ──────────────────────────────────────────
.settings-actions {
  display: flex;
  justify-content: flex-end;
}
</style>

