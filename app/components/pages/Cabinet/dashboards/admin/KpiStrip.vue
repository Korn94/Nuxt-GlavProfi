<!-- app/components/pages/Cabinet/dashboards/admin/KpiStrip.vue -->
<!-- KPI за период со сравнением с предыдущим периодом такой же длины -->
<template>
  <div class="kpi">
    <!-- Контекст: какие даты сравниваются (прошлый период той же длины) -->
    <div class="kpi__context">
      <Icon name="mdi:calendar-range" size="14" />
      <span>Период: <b>{{ compare.curRange }}</b></span>
      <span class="kpi__context-sep">·</span>
      <span>сравнение с предыдущим: <b>{{ compare.prevRange }}</b></span>
    </div>

    <div class="kpi__grid">
      <div
        v-for="item in compare.rows"
        :key="item.key"
        class="kpi__item"
        :class="`kpi__item--${item.tone}`"
        :title="item.tooltip"
      >
        <div class="kpi__head">
          <span class="kpi__icon"><Icon :name="item.icon" size="15" /></span>
          <span class="kpi__label">{{ item.label }}</span>
        </div>

        <div class="kpi__value">{{ item.cur }}</div>

        <!-- Изменение к прошлому периоду -->
        <div class="kpi__compare">
          <span v-if="item.dir === null" class="kpi__delta kpi__delta--flat">{{ item.note }}</span>
          <span v-else-if="item.dir === 0" class="kpi__delta kpi__delta--flat">без изменений</span>
          <template v-else>
            <span class="kpi__delta" :class="`kpi__delta--${item.deltaTone}`">
              <Icon :name="item.dir > 0 ? 'mdi:arrow-up' : 'mdi:arrow-down'" size="12" />
              {{ item.deltaAbs }}
            </span>
            <span v-if="item.deltaPct" class="kpi__pct" :class="`kpi__delta--${item.deltaTone}`">
              ({{ item.deltaPct }})
            </span>
          </template>
        </div>

        <!-- База сравнения -->
        <div class="kpi__prev">
          <span>было {{ item.prev }}</span>
          <span v-if="item.hint" class="kpi__hint">· {{ item.hint }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DashFinance } from '~/types/adminDashboard'
import { buildFinanceCompare, type FinanceComparePeriod } from '~/utils/adminDashboardCompare'

const props = defineProps<{
  finance: DashFinance
  period: FinanceComparePeriod
}>()

const compare = computed(() => buildFinanceCompare(props.finance, props.period))
</script>

<style lang="scss" scoped>
.kpi {
  display: flex;
  flex-direction: column;
  gap: 8px;

  &__context {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);

    b {
      font-weight: 600;
      color: var(--crm-text-primary);
    }
  }

  &__context-sep { color: var(--crm-text-disabled); }

  &__grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;

    @media (max-width: 1100px) {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    @media (max-width: 640px) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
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

  &__compare {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 2px 6px;
    min-height: 17px;
  }

  &__delta {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-size: var(--crm-text-sm);
    font-weight: 700;
    white-space: nowrap;

    &--good { color: var(--crm-success); }
    &--bad { color: var(--crm-danger); }
    &--flat { color: var(--crm-text-muted); font-weight: 500; }
    &--neutral { color: var(--crm-warning); }
  }

  &__pct {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    white-space: nowrap;
  }

  &__prev {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__hint {
    color: var(--crm-text-disabled);
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
