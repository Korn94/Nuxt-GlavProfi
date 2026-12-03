<!-- app/components/pages/Cabinet/Objects/ObjectTabs.vue -->
<template>
  <div class="object-tabs-wrap">
    <div class="object-tabs">
      <NuxtLink
        :to="{ path: `/cabinet/objects/${currentId}`, query: { view: 'all' } }"
        class="object-tab object-tab--all"
        :class="{ 'object-tab--active': allActive }"
        title="Сводный отчёт по всем объектам организации"
      >
        <Icon name="mdi:office-building-multiple" size="14" />
        <span class="object-tab__name">Все объекты</span>
        <span class="object-tab__count">{{ objects.length }}</span>
      </NuxtLink>

      <NuxtLink
        v-for="obj in objects"
        :key="obj.id"
        :to="`/cabinet/objects/${obj.id}`"
        class="object-tab"
        :class="{ 'object-tab--active': !allActive && obj.id === currentId }"
        :title="`${obj.name} · ${statusText(obj.status)}`"
      >
        <span class="object-tab__dot" :class="`object-tab__dot--${obj.status}`" />
        <span class="object-tab__name">{{ obj.name }}</span>
      </NuxtLink>

      <button v-if="canCreate" class="object-tab object-tab--add" type="button" @click="$emit('add')">
        <Icon name="mdi:plus" size="14" />
        Объект
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  objects: any[]
  currentId: number
  allActive: boolean
  canCreate?: boolean
}>()

defineEmits<{ add: [] }>()

const statusTextMap: Record<string, string> = {
  active: 'В работе',
  waiting: 'Ожидание',
  completed: 'Завершён',
  canceled: 'Отменён'
}

function statusText(status: string) {
  return statusTextMap[status] || status
}
</script>

<style lang="scss" scoped>
.object-tabs-wrap {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  padding: 8px;
  overflow-x: auto;
  scrollbar-width: none;
}

.object-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: max-content;
}

.object-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-md);
  background: transparent;
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-sm);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    background: var(--crm-bg-elevated);
    color: var(--crm-text-primary);
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
    color: var(--crm-accent);

    &:hover {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }
  }

  &--all {
    border-color: var(--crm-border);
    background: var(--crm-bg-elevated);
  }

  &--add {
    border-color: var(--crm-border-hover);
    color: var(--crm-text-muted);
  }

  &__name {
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 10px;
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);

    .object-tab--active & {
      background: rgba(0, 195, 245, .2);
      color: var(--crm-accent);
    }
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--crm-text-disabled);

    &--active {
      background: var(--crm-success);
    }

    &--waiting {
      background: var(--crm-warning);
    }

    &--completed {
      background: var(--crm-text-muted);
    }

    &--canceled {
      background: var(--crm-danger);
    }
  }
}

@media (max-width: 767.98px) {
  .object-tab__name {
    max-width: 140px;
  }
}
</style>
