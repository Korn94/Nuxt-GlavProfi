<!-- app/components/pages/Cabinet/dashboards/admin/KpiStrip.vue -->
<!-- KPI за период со сравнением с предыдущим периодом такой же длины -->
<template>
  <div class="kpi">
    <div v-for="item in items" :key="item.key" class="kpi__item" :class="`kpi__item--${item.tone}`">
      <div class="kpi__head">
        <span class="kpi__icon"><Icon :name="item.icon" size="15" /></span>
        <span class="kpi__label">{{ item.label }}</span>
      </div>
      <div class="kpi__value">{{ item.value }}</div>
      <div class="kpi__foot">
        <span v-if="item.delta !== null" class="kpi__delta" :class="`kpi__delta--${item.deltaTone}`">
          <Icon :name="item.delta >= 0 ? 'mdi:arrow-up' : 'mdi:arrow-down'" size="12" />
          {{ Math.abs(item.delta).toLocaleString('ru-RU') }}%
        </span>
        <span class="kpi__hint">{{ item.hint }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DashFinance } from '~/types/adminDashboard'

const props = defineProps<{ finance: DashFinance }>()

type Tone = 'success' | 'danger' | 'warning' | 'info' | 'accent'

const items = computed(() => {
  const f = props.finance
  const p = f.prev
  const profit = f.comings - f.expenses
  const prevProfit = p.comings - p.expenses
  const margin = f.comings > 0 ? Math.round((profit / f.comings) * 1000) / 10 : null

  // good: рост — это хорошо (приходы, прибыль); для расходов цвет инвертируем
  const row = (
    key: string, label: string, icon: string, value: string, tone: Tone,
    cur: number, prev: number, good: boolean, hint: string
  ) => {
    const delta = dashDelta(cur, prev)
    const up = (delta ?? 0) >= 0
    return {
      key, label, icon, value, tone, delta, hint,
      deltaTone: delta === null || delta === 0 ? 'flat' : (up === good ? 'good' : 'bad')
    }
  }

  return [
    row('in', 'Приходы', 'mdi:trending-up', dashMoney(f.comings), 'success', f.comings, p.comings, true, 'к прошлому периоду'),
    row('out', 'Расходы', 'mdi:trending-down', dashMoney(f.expenses), 'danger', f.expenses, p.expenses, false, 'к прошлому периоду'),
    row('profit', 'Прибыль', 'mdi:cash-check', dashMoney(profit), profit >= 0 ? 'accent' : 'danger', profit, prevProfit, true, 'приходы − расходы'),
    {
      key: 'margin', label: 'Маржа', icon: 'mdi:percent-outline',
      value: margin === null ? '—' : `${margin.toLocaleString('ru-RU')}%`,
      tone: (margin ?? 0) >= 0 ? 'info' : 'danger' as Tone,
      delta: null, deltaTone: 'flat', hint: 'прибыль / приходы'
    },
    {
      key: 'pending', label: 'Работы к оплате', icon: 'mdi:clock-outline', value: dashMoney(f.pendingWorks),
      tone: 'warning' as Tone, delta: null, deltaTone: 'flat', hint: 'неоплаченные работы'
    }
  ]
})
</script>

<style lang="scss" scoped>
.kpi {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 1100px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (max-width: 640px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  &__item {
    --kpi-color: var(--crm-accent);
    --kpi-dim: var(--crm-accent-dim);
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px;
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-lg);
    min-width: 0;

    &--success { --kpi-color: var(--crm-success); --kpi-dim: var(--crm-success-dim); }
    &--danger { --kpi-color: var(--crm-danger); --kpi-dim: var(--crm-danger-dim); }
    &--warning { --kpi-color: var(--crm-warning); --kpi-dim: var(--crm-warning-dim); }
    &--info { --kpi-color: var(--crm-info); --kpi-dim: var(--crm-info-dim); }
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__icon {
    width: 26px;
    height: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--crm-radius-md);
    background: var(--kpi-dim);
    color: var(--kpi-color);
    flex-shrink: 0;
  }

  &__label {
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__value {
    font-size: var(--crm-text-xl);
    font-weight: 700;
    color: var(--crm-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__foot {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 16px;
  }

  &__delta {
    display: inline-flex;
    align-items: center;
    font-size: var(--crm-text-xs);
    font-weight: 700;

    &--good { color: var(--crm-success); }
    &--bad { color: var(--crm-danger); }
    &--flat { color: var(--crm-text-muted); }
  }

  &__hint {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-disabled);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
