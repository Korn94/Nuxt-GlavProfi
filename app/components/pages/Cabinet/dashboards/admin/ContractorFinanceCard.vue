<!-- app/components/pages/Cabinet/dashboards/admin/ContractorFinanceCard.vue -->
<!-- Финансы контрагентов: баланс по типам, должники и кредиторы -->
<template>
  <PagesCabinetUiCardsCard title="Финансы контрагентов" flush>
    <template #icon><Icon name="mdi:account-group-outline" size="18" /></template>
    <template #actions>
      <NuxtLink to="/cabinet/contractors" class="crm-btn crm-btn--ghost crm-btn--sm">
        Все контрагенты <Icon name="mdi:arrow-right" size="14" />
      </NuxtLink>
    </template>

    <div class="cf">
      <div class="cf__total">
        <span class="cf__total-label">Общий баланс по контрагентам</span>
        <span class="cf__total-value" :class="c.totalBalance >= 0 ? 'is-pos' : 'is-neg'">
          {{ dashMoney(c.totalBalance) }}
        </span>
      </div>

      <div class="cf__types">
        <NuxtLink v-for="t in types" :key="t.key" :to="`/cabinet/contractors/${t.key}`" class="cf-type">
          <span class="cf-type__icon" :style="{ background: t.bg, color: t.color }">
            <Icon :name="t.icon" size="18" />
          </span>
          <span class="cf-type__info">
            <span class="cf-type__label">{{ t.label }}</span>
            <span class="cf-type__count">{{ t.count }} чел.</span>
          </span>
          <span class="cf-type__balance" :class="t.balance >= 0 ? 'is-pos' : 'is-neg'">{{ dashMoney(t.balance) }}</span>
        </NuxtLink>
      </div>

      <PagesCabinetDashboardsAdminContractorList
        v-if="c.debtors.length"
        title="Нам должны" icon="mdi:arrow-bottom-left" tone="danger"
        :items="c.debtors" :total="c.debtorsTotal"
      />
      <PagesCabinetDashboardsAdminContractorList
        v-if="c.creditors.length"
        title="Мы должны" icon="mdi:arrow-top-right" tone="warning"
        :items="c.creditors" :total="c.creditorsTotal"
      />
      <PagesCabinetDashboardsAdminStateBlock
        v-if="!c.debtors.length && !c.creditors.length"
        compact icon="mdi:check-circle-outline" text="Нет контрагентов с ненулевым балансом"
      />
    </div>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdminDashboardData } from '~/types/adminDashboard'

const props = defineProps<{ data: AdminDashboardData }>()
const c = computed(() => props.data.contractors)

const defs = [
  { key: 'master', label: 'Мастера', icon: 'mdi:hammer', color: '#5b8def', bg: 'rgba(91,141,239,.15)' },
  { key: 'worker', label: 'Рабочие', icon: 'mdi:account-hard-hat', color: '#f5a623', bg: 'rgba(245,166,35,.15)' },
  { key: 'foreman', label: 'Прорабы', icon: 'mdi:briefcase', color: '#00c3f5', bg: 'rgba(0,195,245,.15)' },
  { key: 'office', label: 'Офис', icon: 'mdi:office-building', color: '#9aa0b8', bg: 'rgba(154,160,184,.15)' },
  { key: 'subcontractor', label: 'Подрядчики', icon: 'mdi:handshake-outline', color: '#9b7bff', bg: 'rgba(155,123,255,.15)' }
]

const types = computed(() => defs.map(d => ({
  ...d,
  count: c.value.byType[d.key]?.count ?? 0,
  balance: c.value.byType[d.key]?.totalBalance ?? 0
})))
</script>

<style lang="scss" scoped>
.cf { display: flex; flex-direction: column; }

.cf__total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 16px 14px;
  border-bottom: 1px solid var(--crm-border);

  &-label { font-size: var(--crm-text-sm); color: var(--crm-text-muted); }
  &-value {
    font-size: var(--crm-text-xl);
    font-weight: 700;
    &.is-pos { color: var(--crm-success); }
    &.is-neg { color: var(--crm-danger); }
  }
}

.cf__types {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border-bottom: 1px solid var(--crm-border);

  @media (max-width: 700px) { grid-template-columns: repeat(2, 1fr); }
}

.cf-type {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-right: 1px solid var(--crm-border);
  text-decoration: none;
  transition: var(--crm-transition);

  &:last-child { border-right: none; }
  &:hover { background: var(--crm-bg-elevated); }

  &__icon {
    width: 32px;
    height: 32px;
    border-radius: var(--crm-radius-md);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  &__label { font-size: var(--crm-text-xs); color: var(--crm-text-muted); white-space: nowrap; }
  &__count { font-size: var(--crm-text-xs); color: var(--crm-text-disabled); }

  &__balance {
    font-size: var(--crm-text-sm);
    font-weight: 700;
    flex-shrink: 0;
    &.is-pos { color: var(--crm-success); }
    &.is-neg { color: var(--crm-danger); }
  }
}
</style>
