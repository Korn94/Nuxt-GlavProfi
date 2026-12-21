<!-- app/components/pages/Cabinet/dashboards/admin/AttentionCard.vue -->
<!-- «Требует внимания»: всё срочное в одном месте. Скрыт, если проблем нет -->
<template>
  <section class="attention" :class="{ 'attention--ok': !items.length }">
    <header class="attention__head">
      <Icon :name="items.length ? 'mdi:alert-decagram-outline' : 'mdi:check-decagram-outline'" size="18" />
      <h3 class="attention__title">{{ items.length ? 'Требует внимания' : 'Срочных проблем нет' }}</h3>
    </header>

    <div v-if="items.length" class="attention__list">
      <NuxtLink v-for="item in items" :key="item.key" :to="item.to" class="att" :class="`att--${item.level}`">
        <span class="att__icon"><Icon :name="item.icon" size="16" /></span>
        <span class="att__text">
          <span class="att__value">{{ item.value }}</span>
          <span class="att__label">{{ item.label }}</span>
        </span>
        <Icon name="mdi:chevron-right" size="16" class="att__arrow" />
      </NuxtLink>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdminDashboardData } from '~/types/adminDashboard'

const props = defineProps<{ data: AdminDashboardData }>()

interface Item {
  key: string
  level: 'danger' | 'warning'
  icon: string
  value: number
  label: string
  to: string
}

const items = computed<Item[]>(() => {
  const d = props.data
  const docs = d.documents.inProgress
  const list: Item[] = []

  const push = (key: string, level: Item['level'], icon: string, value: number, forms: [string, string, string], tail: string, to: string) => {
    if (value > 0) list.push({ key, level, icon, value, label: `${dashPlural(value, forms)} ${tail}`.trim(), to })
  }

  push('obj-overdue', 'danger', 'mdi:calendar-alert', d.objects.overdueTotal, ['объект', 'объекта', 'объектов'], 'просрочено', '/cabinet/objects')
  push('tasks-overdue', 'danger', 'mdi:clipboard-alert-outline', d.tasks.overdue, ['задача', 'задачи', 'задач'], 'просрочено', '/cabinet/boards')
  push('creditors', 'danger', 'mdi:account-cash-outline', d.contractors.creditorsTotal, ['контрагент', 'контрагента', 'контрагентов'], 'с отрицательным балансом', '/cabinet/contractors')
  push('contracts', 'warning', 'mdi:file-sign', docs.unsignedContracts, ['договор', 'договора', 'договоров'], 'не подписано (объекты в работе)', '/cabinet/objects')
  push('invoices', 'warning', 'mdi:receipt-text-outline', docs.unpaidInvoices, ['счёт', 'счёта', 'счетов'], 'без отметки об оплате', '/cabinet/objects')
  push('acts', 'warning', 'mdi:file-clock-outline', docs.actsToSign, ['акт', 'акта', 'актов'], 'на подписании', '/cabinet/objects')

  return list
})
</script>

<style lang="scss" scoped>
.attention {
  padding: 14px 16px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-left: 3px solid var(--crm-warning);
  border-radius: var(--crm-radius-lg);

  &--ok {
    border-left-color: var(--crm-success);
    color: var(--crm-success);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--crm-warning);
  }

  &--ok &__head { color: var(--crm-success); }

  &__title {
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 8px;
    margin-top: 12px;
  }
}

.att {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  text-decoration: none;
  transition: var(--crm-transition);
  min-width: 0;

  &:hover {
    border-color: var(--crm-border-hover);
    background: var(--crm-bg-overlay);
  }

  &__icon {
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--crm-radius-sm);
    flex-shrink: 0;
  }

  &--danger &__icon { background: var(--crm-danger-dim); color: var(--crm-danger); }
  &--warning &__icon { background: var(--crm-warning-dim); color: var(--crm-warning); }

  &__text {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  &__value {
    font-size: var(--crm-text-lg);
    font-weight: 700;
    color: var(--crm-text-primary);
  }

  &__label {
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__arrow { color: var(--crm-text-muted); flex-shrink: 0; }
}
</style>
