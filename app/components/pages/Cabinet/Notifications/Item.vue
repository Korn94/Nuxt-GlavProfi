<!-- app/components/pages/Cabinet/Notifications/Item.vue -->
<!-- Одно уведомление в ленте: клик по карточке — «прочитано», кнопка «Перейти» — к событию -->
<template>
  <li class="notif-item" :class="{ 'notif-item--unread': isUnread }">
    <button
      type="button"
      class="notif-item__main"
      :aria-label="isUnread ? `${item.title} — отметить прочитанным` : item.title"
      @click="emit('read', item)"
    >
      <span class="notif-item__dot" aria-hidden="true" />
      <span class="notif-item__icon">
        <Icon :name="icon" size="18" />
      </span>

      <span class="notif-item__content">
        <span class="notif-item__head">
          <span class="notif-item__title">{{ item.title }}</span>
          <time
            class="notif-item__time"
            :datetime="item.createdAt"
            :title="formatNotificationDateTime(item.createdAt)"
          >
            {{ timeLabel }}
          </time>
        </span>

        <span v-if="item.body" class="notif-item__body">{{ item.body }}</span>

        <span class="notif-item__meta">
          <span class="notif-item__category">{{ categoryLabel }}</span>
          <span class="notif-item__type">{{ typeLabel }}</span>
          <span
            v-if="repeatCount > 1"
            class="notif-item__repeat"
            :title="`Склеено изменений: ${repeatCount} (по одному событию за 2 минуты)`"
          >
            ×{{ repeatCount }}
          </span>
          <span v-if="isUnread" class="notif-item__hint">не прочитано</span>
        </span>
      </span>
    </button>

    <button
      v-if="item.link"
      type="button"
      class="crm-btn crm-btn--ghost crm-btn--sm notif-item__go"
      title="Перейти к событию"
      @click.stop="emit('open', item)"
    >
      Перейти
      <Icon name="mdi:chevron-right" size="14" />
    </button>
  </li>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { NotificationDto } from 'shared/types/notifications'
import {
  formatNotificationDateTime,
  formatNotificationTime,
  notificationCategoryLabel,
  notificationTypeIcon,
  notificationTypeLabel
} from './composables/useNotificationFormatters'

const props = defineProps<{
  item: NotificationDto
}>()

const emit = defineEmits<{
  /** Клик по уведомлению — отметить прочитанным */
  read: [item: NotificationDto]
  /** Кнопка «Перейти» — открыть событие (и отметить прочитанным) */
  open: [item: NotificationDto]
}>()

const isUnread = computed(() => !props.item.readAt)
const icon = computed(() => notificationTypeIcon(props.item.type, props.item.category))
const categoryLabel = computed(() => notificationCategoryLabel(props.item.category))
const typeLabel = computed(() => notificationTypeLabel(props.item.type, props.item.category))
/** Сколько событий склеено в это уведомление (анти-спам, окно 2 минуты) */
const repeatCount = computed(() => Number(props.item.payload?.count) || 0)
const timeLabel = computed(() => formatNotificationTime(props.item.createdAt))
</script>

<style lang="scss" scoped>
.notif-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px 4px 0;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  transition: var(--crm-transition);

  &:hover {
    border-color: var(--crm-border-hover);
  }

  &--unread {
    border-color: var(--crm-accent-border);
    background: var(--crm-bg-elevated);
  }

  &__main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 8px 10px 10px;
    background: transparent;
    border: none;
    border-radius: var(--crm-radius-md);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-bg-overlay);
    }
  }

  &__dot {
    width: 8px;
    height: 8px;
    margin-top: 6px;
    border-radius: 50%;
    background: transparent;
    flex-shrink: 0;
  }

  &--unread &__dot {
    background: var(--crm-accent);
    box-shadow: 0 0 0 3px var(--crm-accent-dim);
  }

  &__icon {
    width: 34px;
    height: 34px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    border-radius: var(--crm-radius-md);
    color: var(--crm-accent);
    flex-shrink: 0;
  }

  &__content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
  }

  &__title {
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
    overflow-wrap: anywhere;
  }

  &__time {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
    flex-shrink: 0;
  }

  &__body {
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
    white-space: pre-line;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__category {
    padding: 1px 6px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    border-radius: 8px;
  }

  // Подпись типа события (например «Назначение задачи»)
  &__type {
    color: var(--crm-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 220px;
  }

  // Чип анти-спам склейки: «×3» — сколько событий слито в уведомление
  &__repeat {
    padding: 1px 6px;
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    border-radius: 8px;
    color: var(--crm-accent);
    font-weight: 600;
  }

  &__hint {
    color: var(--crm-accent);
    font-weight: 500;
  }

  &__go {
    flex-shrink: 0;
    margin-right: 4px;
  }
}
</style>
