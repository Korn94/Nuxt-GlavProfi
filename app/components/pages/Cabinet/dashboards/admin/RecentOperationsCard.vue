<!-- app/components/pages/Cabinet/dashboards/admin/RecentOperationsCard.vue -->
<!-- Последние операции: данные приходят готовыми из /api/dashboard/admin -->
<template>
  <PagesCabinetUiCardsCard title="Последние операции" flush>
    <template #icon><Icon name="mdi:history" size="18" /></template>
    <template #actions>
      <NuxtLink to="/cabinet/operation" class="crm-btn crm-btn--ghost crm-btn--sm">
        Все операции <Icon name="mdi:arrow-right" size="14" />
      </NuxtLink>
    </template>

    <div v-if="operations.length" class="ops">
      <component
        :is="op.objectId ? NuxtLink : 'div'"
        v-for="op in operations"
        :key="op.key"
        :to="op.objectId ? `/cabinet/objects/${op.objectId}` : undefined"
        class="op"
        :class="`op--${op.type}`"
      >
        <div class="op__icon">
          <Icon :name="op.type === 'income' ? 'mdi:arrow-bottom-left' : 'mdi:arrow-top-right'" size="16" />
        </div>
        <div class="op__body">
          <div class="op__top">
            <span class="op__type">
              {{ op.type === 'income' ? 'Приход' : (op.category || 'Расход') }}
            </span>
            <span class="op__amount" :class="`op__amount--${op.type}`">
              {{ op.type === 'income' ? '+' : '−' }}{{ dashMoney(op.amount) }}
            </span>
          </div>
          <div class="op__bottom">
            <span v-if="op.objectName" class="op__meta">
              <Icon name="mdi:map-marker-outline" size="12" /> {{ op.objectName }}
            </span>
            <span v-if="op.comment" class="op__meta">
              <Icon name="mdi:comment-outline" size="12" /> {{ op.comment }}
            </span>
            <span class="op__date">{{ dashDateTime(op.operationDate) }}</span>
          </div>
        </div>
      </component>
    </div>
    <PagesCabinetDashboardsAdminStateBlock v-else icon="mdi:history" text="Операций пока нет" />

    <template #footer>
      Показаны последние {{ operations.length }} {{ dashPlural(operations.length, ['операция', 'операции', 'операций']) }}
    </template>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed, resolveComponent } from 'vue'
import type { DashOperation } from '~/types/adminDashboard'

const props = defineProps<{ items: DashOperation[] }>()
const operations = computed(() => props.items)

// Строка — ссылка на объект, если он указан, иначе обычный div
const NuxtLink = resolveComponent('NuxtLink')
</script>

<style lang="scss" scoped>
.ops { display: flex; flex-direction: column; }

.op {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--crm-border);
  text-decoration: none;
  transition: var(--crm-transition);

  &:last-child { border-bottom: none; }
  &:is(a):hover { background: var(--crm-bg-elevated); }

  &__icon {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &--income &__icon { background: var(--crm-success-dim); color: var(--crm-success); }
  &--expense &__icon { background: var(--crm-danger-dim); color: var(--crm-danger); }

  &__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }

  &__top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

  &__type { font-size: var(--crm-text-sm); font-weight: 500; color: var(--crm-text-secondary); }

  &__amount {
    font-size: var(--crm-text-md);
    font-weight: 700;
    flex-shrink: 0;
    &--income { color: var(--crm-success); }
    &--expense { color: var(--crm-danger); }
  }

  &__bottom { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

  &__meta {
    display: flex;
    align-items: center;
    gap: 3px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__date { font-size: var(--crm-text-xs); color: var(--crm-text-disabled); margin-left: auto; flex-shrink: 0; }
}
</style>
