<!-- app/components/pages/Cabinet/Notifications/List.vue -->
<!-- Лента уведомлений: загрузка, ошибка, пустое состояние, «Показать ещё» -->
<template>
  <div class="notif-list">
    <!-- Первичная загрузка -->
    <div v-if="loading && !items.length" class="notif-state">
      <Icon name="mdi:loading" size="22" class="notif-state__spin" />
      <p class="notif-state__text">Загрузка уведомлений…</p>
    </div>

    <!-- Ошибка загрузки -->
    <div v-else-if="error && !items.length" class="notif-state notif-state--error">
      <Icon name="mdi:alert-circle-outline" size="26" />
      <p class="notif-state__title">Не удалось загрузить уведомления</p>
      <p class="notif-state__text">{{ error }}</p>
      <button type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="emit('retry')">
        <Icon name="mdi:refresh" size="14" />
        Повторить
      </button>
    </div>

    <!-- Пусто -->
    <div v-else-if="!items.length" class="notif-state">
      <Icon name="mdi:bell-off-outline" size="28" />
      <p class="notif-state__title">{{ emptyTitle }}</p>
      <p class="notif-state__text">{{ emptyText }}</p>
    </div>

    <!-- Список -->
    <template v-else>
      <ul class="notif-list__items">
        <PagesCabinetNotificationsItem
          v-for="item in items"
          :key="item.id"
          :item="item"
          @read="emit('read', $event)"
          @open="emit('open', $event)"
        />
      </ul>

      <div v-if="hasMore" class="notif-list__more">
        <button
          type="button"
          class="crm-btn crm-btn--ghost crm-btn--sm"
          :disabled="loadingMore"
          @click="emit('load-more')"
        >
          <Icon v-if="loadingMore" name="mdi:loading" size="14" class="notif-state__spin" />
          {{ loadingMore ? 'Загрузка…' : 'Показать ещё' }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { NotificationCategory } from 'shared/constants/notifications'
import type { NotificationDto } from 'shared/types/notifications'
import {
  notificationCategoryDescription,
  notificationCategoryLabel
} from './composables/useNotificationFormatters'

const props = defineProps<{
  items: NotificationDto[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
  category: NotificationCategory | null
}>()

const emit = defineEmits<{
  read: [item: NotificationDto]
  open: [item: NotificationDto]
  retry: []
  'load-more': []
}>()

const emptyTitle = computed(() => {
  if (props.category) return `В разделе «${notificationCategoryLabel(props.category)}» пока пусто`
  return 'Уведомлений пока нет'
})

const emptyText = computed(() => {
  if (props.category) return notificationCategoryDescription(props.category)
  return 'Здесь появятся заявки с сайта и другие события'
})
</script>

<style lang="scss" scoped>
.notif-list {
  display: flex;
  flex-direction: column;
  gap: 14px;

  &__items {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__more {
    display: flex;
    justify-content: center;
  }
}

.notif-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 16px;
  background: var(--crm-bg-surface);
  border: 1px dashed var(--crm-border);
  border-radius: var(--crm-radius-lg);
  color: var(--crm-text-muted);
  text-align: center;

  &--error {
    color: var(--crm-danger);
  }

  &__title {
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__text {
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }

  &__spin {
    animation: notif-spin 1s linear infinite;
  }
}

@keyframes notif-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
