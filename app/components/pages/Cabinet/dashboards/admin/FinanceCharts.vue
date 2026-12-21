<!-- app/components/pages/Cabinet/dashboards/admin/FinanceCharts.vue -->
<!-- Динамика приходов/расходов за 6 месяцев + структура расходов за период -->
<template>
  <PagesCabinetUiCardsCard title="Финансы" flush>
    <template #icon><Icon name="mdi:chart-areaspline" size="18" /></template>
    <template #actions>
      <NuxtLink to="/cabinet/operation" class="crm-btn crm-btn--ghost crm-btn--sm">
        Операции <Icon name="mdi:arrow-right" size="14" />
      </NuxtLink>
    </template>

    <div class="fin">
      <!-- Итог: приходы − расходы + баланс материалов -->
      <div class="fin__total">
        <span class="fin__total-label">Баланс за период</span>
        <span class="fin__total-value" :class="total >= 0 ? 'is-pos' : 'is-neg'">{{ dashMoney(total) }}</span>
      </div>
      <div class="fin__total-note">
        приходы − расходы + баланс материалов ({{ dashMoney(finance.materialsBalance) }})
      </div>

      <div class="fin__grid">
        <section class="fin__block">
          <h4 class="fin__title">Динамика за 6 месяцев</h4>
          <PagesCabinetDashboardsAdminDashChart :build="buildTrend" :height="230" />
        </section>

        <section class="fin__block">
          <h4 class="fin__title">Расходы по категориям</h4>
          <PagesCabinetDashboardsAdminDashChart v-if="categories.length" :build="buildCategories" :height="230" />
          <PagesCabinetDashboardsAdminStateBlock v-else compact icon="mdi:chart-donut" text="Нет расходов за период" />
        </section>
      </div>
    </div>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EChartsOption } from 'echarts'
import { echarts } from '~/lib/echarts'
import type { AdminDashboardData, DashChartColors } from '~/types/adminDashboard'

const props = defineProps<{ data: AdminDashboardData }>()

const finance = computed(() => props.data.finance)
const categories = computed(() => props.data.categories)
const total = computed(() => finance.value.comings - finance.value.expenses + finance.value.materialsBalance)

const COLORS = ['#f25f5c', '#f5a623', '#5b8def', '#00c3f5', '#3dd68c', '#b085f5', '#9aa0b8']

function buildTrend(c: DashChartColors): EChartsOption {
  const rows = props.data.trend
  const bar = (name: string, key: 'comings' | 'expenses', color: string) => ({
    name,
    type: 'bar' as const,
    barMaxWidth: 18,
    data: rows.map(r => r[key]),
    itemStyle: {
      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color }, { offset: 1, color: `${color}55` }
      ]),
      borderRadius: [4, 4, 0, 0]
    }
  })

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const list = Array.isArray(params) ? params : [params]
        const r = rows[list[0].dataIndex]!
        const lines = list.map((p: any) => `${p.marker} ${p.seriesName}: <b>${dashMoney(p.value)}</b>`)
        return `${dashMonthLabel(r.month)}<br/>${lines.join('<br/>')}`
      }
    },
    legend: { top: 0, right: 0, textStyle: { color: c.text, fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
    grid: { left: 4, right: 8, top: 30, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      data: rows.map(r => dashMonthLabel(r.month, true)),
      axisLabel: { color: c.muted, fontSize: 11 },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: c.grid } }
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: c.muted, fontSize: 11, formatter: (v: number) => dashMoneyShort(v) },
      splitLine: { lineStyle: { color: c.grid } }
    },
    series: [
      bar('Приходы', 'comings', '#3dd68c'),
      bar('Расходы', 'expenses', '#f25f5c'),
      {
        name: 'Прибыль',
        type: 'line',
        smooth: true,
        symbolSize: 6,
        data: rows.map(r => r.profit),
        lineStyle: { color: '#00c3f5', width: 2 },
        itemStyle: { color: '#00c3f5' }
      }
    ]
  }
}

function buildCategories(c: DashChartColors): EChartsOption {
  const sum = categories.value.reduce((s, r) => s + r.total, 0)
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => `${p.marker} ${p.name}<br/><b>${dashMoney(p.value)}</b> (${p.percent}%)`
    },
    legend: {
      orient: 'vertical', right: 0, top: 'middle', itemWidth: 10, itemHeight: 10,
      textStyle: { color: c.text, fontSize: 11 }
    },
    series: [{
      type: 'pie',
      radius: ['52%', '78%'],
      center: ['32%', '50%'],
      itemStyle: { borderColor: c.tooltipBg, borderWidth: 2, borderRadius: 4 },
      label: {
        show: true, position: 'center', color: c.tooltipText, fontSize: 13, fontWeight: 700,
        formatter: () => dashMoneyShort(sum)
      },
      labelLine: { show: false },
      data: categories.value.map((r, i) => ({
        name: r.type, value: r.total, itemStyle: { color: COLORS[i % COLORS.length] }
      }))
    }]
  }
}
</script>

<style lang="scss" scoped>
.fin {
  display: flex;
  flex-direction: column;
  padding: 14px 16px 16px;
  gap: 4px;

  &__total {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__total-label { font-size: var(--crm-text-sm); color: var(--crm-text-muted); }

  &__total-value {
    font-size: var(--crm-text-xl);
    font-weight: 700;
    &.is-pos { color: var(--crm-success); }
    &.is-neg { color: var(--crm-danger); }
  }

  &__total-note { font-size: var(--crm-text-xs); color: var(--crm-text-disabled); }

  &__grid {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: 20px;
    margin-top: 12px;

    @media (max-width: 1000px) { grid-template-columns: minmax(0, 1fr); }
  }

  &__block { min-width: 0; }

  &__title {
    margin: 0 0 6px;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-secondary);
  }
}
</style>
