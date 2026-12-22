<!-- app/components/pages/Cabinet/dashboards/admin/FinanceCharts.vue -->
<!-- Финансы: итог, динамика за 6 месяцев / сравнение с прошлым годом по месяцам + структура расходов -->
<template>
  <PagesCabinetUiCardsCard title="Финансы" flush>
    <template #icon><Icon name="mdi:chart-areaspline" size="18" /></template>
    <template #actions>
      <!-- Переключатель графика: динамика за 6 месяцев ⇄ сравнение год к году -->
      <button
        type="button"
        class="crm-btn crm-btn--ghost crm-btn--sm fin__mode"
        :class="{ 'fin__mode--active': mode === 'year' }"
        :title="mode === 'year' ? 'Вернуть динамику за 6 месяцев' : 'Сравнить финансы с прошлым годом по месяцам'"
        @click="toggleMode"
      >
        <Icon :name="mode === 'year' ? 'mdi:chart-bar' : 'mdi:compare-horizontal'" size="14" />
        {{ mode === 'year' ? '6 месяцев' : 'Год к году' }}
      </button>
      <NuxtLink to="/cabinet/operation" class="crm-btn crm-btn--ghost crm-btn--sm">
        Операции <Icon name="mdi:arrow-right" size="14" />
      </NuxtLink>
    </template>

    <div class="fin">
      <!-- Итог: в обычном режиме — баланс за период, в режиме года — прибыль за год к прошлому -->
      <div class="fin__total">
        <span class="fin__total-label">{{ totalLabel }}</span>
        <span class="fin__total-value" :class="totalValue >= 0 ? 'is-pos' : 'is-neg'">{{ dashMoney(totalValue) }}</span>
      </div>
      <div class="fin__total-note">{{ totalNote }}</div>

      <div class="fin__grid">
        <section class="fin__block">
          <h4 class="fin__title">{{ chartTitle }}</h4>

          <!-- Год к году: итоги и дельты по приходам/расходам/прибыли -->
          <div v-if="mode === 'year'" class="fin__summary">
            <div
              v-for="row in yearView.rows"
              :key="row.key"
              class="fin__summary-item"
              :title="row.tooltip"
            >
              <span class="fin__summary-label">{{ row.label }}</span>
              <span class="fin__summary-value">{{ row.cur }}</span>
              <span class="fin__summary-prev">было {{ row.prev }}</span>
              <span v-if="row.dir === 0" class="fin__summary-delta is-flat">без изменений</span>
              <span v-else-if="row.dir" class="fin__summary-delta" :class="`is-${row.deltaTone}`">
                <Icon :name="row.dir > 0 ? 'mdi:arrow-up' : 'mdi:arrow-down'" size="12" />
                {{ row.deltaAbs }}<template v-if="row.deltaPct"> ({{ row.deltaPct }})</template>
              </span>
            </div>
          </div>

          <!-- key по generatedAt: DashChart следит только за ссылкой build, поэтому пересоздаём график на новых данных -->
          <PagesCabinetDashboardsAdminDashChart
            v-if="mode === 'trend'"
            :key="`trend-${data.generatedAt}`"
            :build="buildTrend"
            :height="230"
          />
          <PagesCabinetDashboardsAdminDashChart
            v-else
            :key="`year-${data.generatedAt}`"
            :build="buildYear"
            :height="230"
          />
        </section>

        <section class="fin__block">
          <h4 class="fin__title">Расходы по категориям</h4>
          <PagesCabinetDashboardsAdminDashChart
            v-if="categories.length"
            :key="`cat-${data.generatedAt}`"
            :build="buildCategories"
            :height="230"
          />
          <PagesCabinetDashboardsAdminStateBlock v-else compact icon="mdi:chart-donut" text="Нет расходов за период" />
        </section>
      </div>
    </div>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { EChartsOption } from 'echarts'
import { echarts } from '~/lib/echarts'
import type { AdminDashboardData, DashChartColors } from '~/types/adminDashboard'
import { buildYearCompare } from '~/utils/adminDashboardCompare'

const props = defineProps<{ data: AdminDashboardData }>()

/** Режим графика: динамика за 6 месяцев или помесячное сравнение с прошлым годом */
type ChartMode = 'trend' | 'year'
const mode = ref<ChartMode>('trend')

function toggleMode() {
  mode.value = mode.value === 'year' ? 'trend' : 'year'
}

const finance = computed(() => props.data.finance)
const categories = computed(() => props.data.categories)
const total = computed(() => finance.value.comings - finance.value.expenses + finance.value.materialsBalance)
const yearView = computed(() => buildYearCompare(props.data.yearCompare))

/** Верхний итог: в обычном режиме — баланс за период, в режиме года — прибыль за год к прошлому */
const totalLabel = computed(() => (mode.value === 'year' ? `Прибыль за ${yearView.value.year} год` : 'Баланс за период'))
const totalValue = computed(() => (mode.value === 'year' ? yearView.value.curProfit : total.value))

const totalNote = computed(() => {
  if (mode.value === 'trend') {
    return `приходы − расходы + баланс материалов (${dashMoney(finance.value.materialsBalance)})`
  }
  const y = yearView.value
  const diff = y.curProfit - y.prevProfit
  const pct = diff !== 0 && y.prevProfit > 0 ? Math.round((diff / y.prevProfit) * 1000) / 10 : null
  const change = diff === 0
    ? 'без изменений'
    : `${dashSignedMoney(diff)}${pct !== null ? ` (${dashSignedNumber(pct, '%')})` : ''}`
  return `приходы − расходы · за ${y.prevYear} год: ${dashMoney(y.prevProfit)} (${change})`
})

const chartTitle = computed(() => (
  mode.value === 'year'
    ? `Сравнение с прошлым годом: ${yearView.value.year} vs ${yearView.value.prevYear}`
    : 'Динамика за 6 месяцев'
))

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

/** Помесячное сравнение: приходы/расходы текущего года (сплошные) и прошлого (полупрозрачные) */
function buildYear(c: DashChartColors): EChartsOption {
  const rows = yearView.value.months
  const { year, prevYear } = yearView.value

  const bar = (name: string, key: 'comings' | 'expenses', side: 'cur' | 'prev', color: string) => ({
    name,
    type: 'bar' as const,
    barMaxWidth: 12,
    data: rows.map(r => r[side][key]),
    itemStyle: {
      color: side === 'cur'
        ? new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color }, { offset: 1, color: `${color}55` }
        ])
        : `${color}55`,
      borderRadius: [4, 4, 0, 0]
    }
  })

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const list = Array.isArray(params) ? params : [params]
        const m = rows[list[0].dataIndex]!
        const lines = list.map((p: any) => `${p.marker} ${p.seriesName}: <b>${dashMoney(p.value)}</b>`)
        const diff = m.cur.profit - m.prev.profit
        const pct = diff !== 0 && m.prev.profit > 0 ? Math.round((diff / m.prev.profit) * 1000) / 10 : null
        const profitLine = `Прибыль: <b>${dashMoney(m.cur.profit)}</b> против ${dashMoney(m.prev.profit)}` +
          ` (${dashSignedMoney(diff)}${pct !== null ? `, ${dashSignedNumber(pct, '%')}` : ''})`
        return `${m.title}<br/>${lines.join('<br/>')}<br/>${profitLine}`
      }
    },
    legend: { top: 0, right: 0, textStyle: { color: c.text, fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
    grid: { left: 4, right: 8, top: 30, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      data: rows.map(r => r.label),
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
      bar(`Приходы ${year}`, 'comings', 'cur', '#3dd68c'),
      bar(`Приходы ${prevYear}`, 'comings', 'prev', '#3dd68c'),
      bar(`Расходы ${year}`, 'expenses', 'cur', '#f25f5c'),
      bar(`Расходы ${prevYear}`, 'expenses', 'prev', '#f25f5c')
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

  // ── Итоги сравнения «год к году» ──────────────────────────────────
  &__summary {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 8px;
  }

  &__summary-item {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 2px 8px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    cursor: default;
  }

  &__summary-label {
    font-weight: 600;
    color: var(--crm-text-secondary);
  }

  &__summary-value {
    font-size: var(--crm-text-sm);
    font-weight: 700;
    color: var(--crm-text-primary);
  }

  &__summary-prev { color: var(--crm-text-disabled); }

  &__summary-delta {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-weight: 600;
    white-space: nowrap;

    &.is-good { color: var(--crm-success); }
    &.is-bad { color: var(--crm-danger); }
    &.is-flat,
    &.is-neutral { color: var(--crm-text-muted); }
  }
}

// ── Кнопка-переключатель графика ────────────────────────────────────
.fin__mode--active {
  background: var(--crm-accent-dim);
  border-color: var(--crm-accent-border);
  color: var(--crm-accent);

  &:hover {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent);
    color: var(--crm-accent);
  }
}
</style>
