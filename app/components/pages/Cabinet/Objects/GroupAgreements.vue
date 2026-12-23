<!-- app/components/pages/Cabinet/Objects/GroupAgreements.vue -->
<template>
  <div class="group-agreements">
    <div class="group-agreements__title">
      <Icon name="mdi:handshake-outline" size="16" />
      Договорённости по объектам
      <span class="group-agreements__count">{{ objects.length }}</span>
    </div>

    <div v-for="obj in objects" :key="obj.id" class="group-agreement">
      <button class="group-agreement__header" type="button" @click="toggle(obj.id)">
        <span class="group-agreement__dot" :class="`group-agreement__dot--${obj.status}`" />
        <span class="group-agreement__name">{{ obj.name }}</span>
        <span v-if="obj.address" class="group-agreement__address">{{ obj.address }}</span>
        <Icon
          name="mdi:chevron-down"
          size="18"
          class="group-agreement__chevron"
          :class="{ 'group-agreement__chevron--collapsed': isCollapsed(obj.id) }"
        />
      </button>

      <div v-show="!isCollapsed(obj.id)" class="group-agreement__body">
        <PagesCabinetObjectsAgreements
          v-if="isLoaded(obj.id)"
          :object-id="obj.id"
          :refresh-key="refreshKey"
          @changed="$emit('changed')"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  objects: any[]
  /** Тик realtime-обновлений: прокидывается в дочерние блоки договорённостей */
  refreshKey?: number
}>()
defineEmits<{ changed: [] }>()

// В сводном режиме по умолчанию всё свёрнуто: договорённости объекта грузятся
// только при раскрытии (иначе на каждый объект организации уходил свой запрос).
const expanded = ref<Set<number>>(new Set())
// Раскрытые хотя бы раз объекты остаются смонтированными — повторно данные
// не запрашиваются.
const loaded = ref<Set<number>>(new Set())

watch(
  () => props.objects.map(obj => obj.id).join(','),
  () => {
    // Убираем из состояния объекты, которых больше нет в организации.
    // Уже раскрытые пользователем остаются раскрытыми, новые — свёрнуты.
    const ids = new Set(props.objects.map(obj => obj.id))
    expanded.value = new Set([...expanded.value].filter(id => ids.has(id)))
  },
  { immediate: true }
)

function isCollapsed(id: number) {
  return !expanded.value.has(id)
}

function isLoaded(id: number) {
  return loaded.value.has(id)
}

function toggle(id: number) {
  const next = new Set(expanded.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
    loaded.value = new Set([...loaded.value, id])
  }
  expanded.value = next
}
</script>

<style lang="scss" scoped>
.group-agreements {
  display: flex;
  flex-direction: column;
  gap: 10px;

  &__title {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 700;
    padding: 1px 7px;
    border-radius: 10px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-muted);
  }
}

.group-agreement {
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;

  &__header {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 11px 14px;
    background: var(--crm-bg-elevated);
    border: none;
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    text-align: left;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-bg-overlay);
    }
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--crm-text-disabled);

    &--active { background: var(--crm-success); }
    &--waiting { background: var(--crm-warning); }
    &--completed { background: var(--crm-text-muted); }
    &--canceled { background: var(--crm-danger); }
  }

  &__name {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__address {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__chevron {
    margin-left: auto;
    color: var(--crm-text-muted);
    transition: var(--crm-transition);

    &--collapsed {
      transform: rotate(-90deg);
    }
  }

  &__body {
    padding: 14px;
    background: var(--crm-bg-surface);
  }
}
</style>
