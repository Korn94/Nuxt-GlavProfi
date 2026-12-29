<!-- app/components/pages/Cabinet/Notifications/Tabs.vue -->
<!-- Вкладки-категории центра уведомлений: «Все» + категории из shared-констант -->
<template>
  <div class="notif-tabs" role="tablist" aria-label="Категории уведомлений">
    <button
      v-for="tab in tabs"
      :key="tab.key"
      type="button"
      role="tab"
      class="notif-tabs__tab"
      :class="{ 'notif-tabs__tab--active': active === tab.id }"
      :aria-selected="active === tab.id"
      @click="emit('update:active', tab.id)"
    >
      <Icon :name="tab.icon" size="15" class="notif-tabs__icon" />
      <span class="notif-tabs__label">{{ tab.label }}</span>
      <span v-if="tab.unread > 0" class="notif-tabs__badge">
        {{ tab.unread > 99 ? '99+' : tab.unread }}
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_META,
  type NotificationCategory
} from 'shared/constants/notifications'
import type { NotificationUnreadCounts } from 'shared/types/notifications'

const props = defineProps<{
  /** Активная категория; null — «Все» */
  active: NotificationCategory | null
  /** Счётчики непрочитанных (всего и по категориям) */
  unread: NotificationUnreadCounts
}>()

const emit = defineEmits<{
  'update:active': [category: NotificationCategory | null]
}>()

interface TabItem {
  key: string
  id: NotificationCategory | null
  label: string
  icon: string
  unread: number
}

const tabs = computed<TabItem[]>(() => [
  {
    key: 'all',
    id: null,
    label: 'Все',
    icon: 'mdi:bell-outline',
    unread: props.unread.all
  },
  ...NOTIFICATION_CATEGORIES.map(category => ({
    key: category,
    id: category as NotificationCategory | null,
    label: NOTIFICATION_CATEGORY_META[category].label,
    icon: NOTIFICATION_CATEGORY_META[category].icon,
    unread: props.unread.byCategory[category] ?? 0
  }))
])
</script>

<style lang="scss" scoped>
.notif-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;

  &__tab {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 12px;
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-sm);
    font-weight: 500;
    cursor: pointer;
    transition: var(--crm-transition);
    white-space: nowrap;

    &:hover {
      border-color: var(--crm-border-hover);
      color: var(--crm-text-primary);
    }

    &--active {
      background: var(--crm-accent-dim);
      border-color: var(--crm-accent-border);
      color: var(--crm-accent);
    }
  }

  &__icon {
    flex-shrink: 0;
  }

  &__badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    background: var(--crm-danger);
    color: #fff;
    border-radius: 9px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }
}
</style>
