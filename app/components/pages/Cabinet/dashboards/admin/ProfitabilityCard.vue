<!-- app/components/pages/Cabinet/dashboards/admin/ProfitabilityCard.vue -->
<!-- Прибыльность объектов в работе: лучшие и убыточные. Прибыль = приход + материалы клиента − материалы − работы -->
<template>
  <PagesCabinetUiCardsCard title="Прибыльность объектов" flush>
    <template #icon><Icon name="mdi:chart-bar" size="18" /></template>

    <div v-if="hasData" class="pr">
      <PagesCabinetDashboardsAdminDashChart v-if="rows.length" :build="buildChart" :height="chartHeight" />

      <div v-if="worst.length" class="pr__warn">
        <div class="pr__warn-head"><Icon name="mdi:trending-down" size="14" /> Убыточные объекты</div>
        <NuxtLink v-for="o in worst" :key="o.id" :to="`/cabinet/objects/${o.id}`" class="pr__row">
          <span class="pr__name">{{ o.name }}</span>
          <span class="pr__val pr__val--neg">{{ dashMoney(o.profit) }}</span>
        </NuxtLink>
      </div>
    </div>
    <PagesCabinetDashboardsAdminStateBlock v-else icon="mdi:chart-bar" text="Нет объектов в работе с движением денег" />

    <template #footer>Объекты со статусами «Активные» и «Ожидание»</template>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EChartsOption } from 'echarts'
import type { AdminDashboardData, DashChartColors } from '~/types/adminDashboard'

const props = defineProps<{ data: AdminDashboardData }>()

const best = computed(() => props.data.profitability.best)
const worst = computed(() => props.data.profitability.worst)
const rows = computed(() => [...best.value].reverse()) // на горизонтальной диаграмме первый — снизу
const hasData = computed(() => best.value.length > 0 || worst.value.length > 0)
const chartHeight = computed(() => Math.max(120, rows.value.length * 34 + 20))

function buildChart(c: DashChartColors): EChartsOption {
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const r = rows.value[params[0].dataIndex]!
        const margin = r.margin === null ? '—' : `${r.margin.toLocaleString('ru-RU')}%`
        return `<b>${r.name}</b><br/>Прибыль: <b>${dashMoney(r.profit)}</b><br/>Приход: ${dashMoney(r.income)}<br/>Маржа: ${margin}`
      }
    },
    grid: { left: 4, right: 70, top: 4, bottom: 4, containLabel: true },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category',
      data: rows.value.map(r => r.name),
      axisLabel: { color: c.text, fontSize: 12, width: 130, overflow: 'truncate' },
      axisTick: { show: false },
      axisLine: { show: false }
    },
    series: [{
      type: 'bar',
      barMaxWidth: 14,
      data: rows.value.map(r => r.profit),
      itemStyle: { color: '#3dd68c', borderRadius: [0, 4, 4, 0] },
      label: {
        show: true, position: 'right', color: c.text, fontSize: 11,
        formatter: (p: any) => dashMoneyShort(p.value)
      }
    }]
  }
}
</script>

<style lang="scss" scoped>
.pr { padding: 12px 16px; display: flex; flex-direction: column; gap: 12px; }

.pr__warn {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--crm-border);

  &-head {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 2px;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-danger);
  }
}

.pr__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  background: var(--crm-danger-dim);
  border-radius: var(--crm-radius-md);
  text-decoration: none;
  transition: var(--crm-transition);

  &:hover { filter: brightness(1.15); }
}

.pr__name {
  min-width: 0;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pr__val { font-size: var(--crm-text-sm); font-weight: 700; flex-shrink: 0; &--neg { color: var(--crm-danger); } }
</style>
