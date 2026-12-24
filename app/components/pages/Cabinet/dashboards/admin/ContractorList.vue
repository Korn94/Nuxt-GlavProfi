<!-- app/components/pages/Cabinet/dashboards/admin/ContractorList.vue -->
<!-- Список контрагентов с балансом (общий для «Нам должны» и «Мы должны») -->
<template>
  <section class="cl" :class="`cl--${tone}`">
    <header class="cl__head">
      <span class="cl__title"><Icon :name="icon" size="14" /> {{ title }}</span>
      <span class="cl__count">{{ total }}</span>
    </header>
    <div class="cl__list">
      <NuxtLink v-for="c in items" :key="`${c.type}-${c.id}`" :to="`/cabinet/contractors/${c.type}/${c.id}`" class="cl__row">
        <span class="cl__icon"><Icon :name="typeIcons[c.type] || 'mdi:account'" size="14" /></span>
        <span class="cl__name">{{ c.name }}</span>
        <span class="cl__type">{{ typeLabels[c.type] }}</span>
        <span class="cl__balance">{{ dashMoney(c.balance) }}</span>
      </NuxtLink>
    </div>
    <div v-if="total > items.length" class="cl__more">и ещё {{ total - items.length }}</div>
  </section>
</template>

<script setup lang="ts">
import type { DashContractorRow } from '~/types/adminDashboard'

defineProps<{
  title: string
  icon: string
  tone: 'danger' | 'warning'
  items: DashContractorRow[]
  total: number
}>()

const typeIcons: Record<string, string> = {
  master: 'mdi:hammer',
  worker: 'mdi:account-hard-hat',
  foreman: 'mdi:briefcase',
  office: 'mdi:office-building'
}

const typeLabels: Record<string, string> = {
  master: 'Мастер',
  worker: 'Рабочий',
  foreman: 'Прораб',
  office: 'Офис',
  subcontractor: 'Подрядчик'
}
</script>

<style lang="scss" scoped>
.cl {
  border-bottom: 1px solid var(--crm-border);
  &:last-child { border-bottom: none; }

  &__head { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px 8px; }

  &__title {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-secondary);
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 700;
    padding: 1px 7px;
    border-radius: 10px;
  }

  &--danger &__count { background: var(--crm-danger-dim); color: var(--crm-danger); }
  &--warning &__count { background: var(--crm-warning-dim); color: var(--crm-warning); }
  &--danger &__balance { color: var(--crm-danger); }
  &--warning &__balance { color: var(--crm-warning); }

  &__list { display: flex; flex-direction: column; padding: 0 8px 8px; gap: 2px; }

  &__row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--crm-radius-md);
    text-decoration: none;
    transition: var(--crm-transition);
    &:hover { background: var(--crm-bg-elevated); }
  }

  &__icon {
    width: 24px;
    height: 24px;
    border-radius: var(--crm-radius-sm);
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__name {
    flex: 1;
    min-width: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__type { font-size: var(--crm-text-xs); color: var(--crm-text-disabled); flex-shrink: 0; }
  &__balance { font-size: var(--crm-text-sm); font-weight: 700; flex-shrink: 0; }
  &__more { padding: 0 16px 10px; font-size: var(--crm-text-xs); color: var(--crm-text-muted); text-align: center; }
}
</style>
