<!-- app/components/pages/Cabinet/Analytics/PageDetails.vue -->
<!--
  Аналитика одной страницы: KPI, график «клики / показы» по дням, таблица запросов, регионы.
  Данные: GET /api/search-analytics/page?path=…
-->
<template>
  <div class="details">
    <PagesCabinetUiLayoutPageTitle title="Аналитика страницы" icon="mdi:chart-line">
      <template #subtitle>{{ path }}</template>
      <template #actions>
        <NuxtLink to="/cabinet/analytics" class="crm-btn crm-btn--ghost crm-btn--sm">
          <Icon name="mdi:arrow-left" size="14" />
          К списку
        </NuxtLink>
        <a :href="path" target="_blank" rel="noopener" class="crm-btn crm-btn--ghost crm-btn--sm">
          <Icon name="mdi:open-in-new" size="14" />
          Открыть
        </a>
      </template>
    </PagesCabinetUiLayoutPageTitle>

    <div class="details__content">
      <div v-if="loading" class="state">Загрузка…</div>
      <div v-else-if="error" class="state state--err">{{ error }}</div>

      <div v-show="data && !loading && !error" class="details__body">
        <div class="kpi">
          <div v-for="item in kpi" :key="item.label" class="kpi__item">
            <div class="kpi__label">{{ item.label }}</div>
            <div class="kpi__value">{{ item.value }}</div>
          </div>
        </div>
        <div class="period">Данные за {{ formatDate(data?.firstDate ?? null) }} — {{ formatDate(data?.lastDate ?? null) }}</div>

        <div class="card">
          <div class="card__title">Клики и показы по дням</div>
          <div ref="chartEl" class="chart" />
        </div>

        <div class="grid">
          <div class="card">
            <div class="card__head">
              <div class="card__title">Поисковые запросы <span class="muted">({{ data?.queries.length ?? 0 }})</span></div>
              <input v-model="search" class="search" type="search" placeholder="Поиск по запросам…">
            </div>
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Запрос</th>
                    <th class="num sortable" @click="sortBy('clicks')">Клики{{ arrow('clicks') }}</th>
                    <th class="num sortable" @click="sortBy('impressions')">Показы{{ arrow('impressions') }}</th>
                    <th class="num sortable" @click="sortBy('ctr')">CTR{{ arrow('ctr') }}</th>
                    <th class="num sortable" @click="sortBy('position')">Позиция{{ arrow('position') }}</th>
                    <th class="num sortable" @click="sortBy('days')">Дней{{ arrow('days') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in visibleQueries" :key="row.query">
                    <td class="query">{{ row.query }}</td>
                    <td class="num">{{ fmt(row.clicks) }}</td>
                    <td class="num">{{ fmt(row.impressions) }}</td>
                    <td class="num">{{ row.ctr }}%</td>
                    <td class="num">{{ row.position }}</td>
                    <td class="num">{{ row.days }}</td>
                  </tr>
                  <tr v-if="!visibleQueries.length">
                    <td colspan="6" class="empty">Ничего не найдено</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card__title">Регионы</div>
            <table class="table">
              <thead>
                <tr><th>Регион</th><th class="num">Клики</th><th class="num">Показы</th></tr>
              </thead>
              <tbody>
                <tr v-for="row in data?.regions ?? []" :key="row.region">
                  <td>{{ row.label }}</td>
                  <td class="num">{{ fmt(row.clicks) }}</td>
                  <td class="num">{{ fmt(row.impressions) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ECharts, EChartsOption } from 'echarts'
import { echarts } from '~/lib/echarts'
import { useApi } from '~/composables/useApi'
import { chartThemeColors } from '../Online/composables/useEchartsTheme'
import type { AnalyticsPageDetailsResponse, AnalyticsQueryRow } from 'shared/types/analytics'

const props = defineProps<{ path: string }>()

const api = useApi()

const data = ref<AnalyticsPageDetailsResponse | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const search = ref('')
type SortKey = 'clicks' | 'impressions' | 'ctr' | 'position' | 'days'
const sortKey = ref<SortKey>('clicks')
const sortDesc = ref(true)

const chartEl = ref<HTMLElement | null>(null)
let chart: ECharts | null = null
let resizeObserver: ResizeObserver | null = null

const numberFormat = new Intl.NumberFormat('ru-RU')
const fmt = (value: number) => numberFormat.format(value)

function formatDate(date: string | null): string {
  if (!date) return '—'
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}

const kpi = computed(() => {
  const totals = data.value?.totals
  if (!totals) return []
  return [
    { label: 'Клики', value: fmt(totals.clicks) },
    { label: 'Показы', value: fmt(totals.impressions) },
    { label: 'CTR', value: `${totals.ctr}%` },
    { label: 'Средняя позиция', value: String(totals.position) },
    { label: 'Запросов', value: fmt(totals.queries) },
  ]
})

function sortBy(key: SortKey) {
  if (sortKey.value === key) {
    sortDesc.value = !sortDesc.value
  } else {
    sortKey.value = key
    // Для позиции «лучше» — меньшее число
    sortDesc.value = key !== 'position'
  }
}

const arrow = (key: SortKey) => (sortKey.value === key ? (sortDesc.value ? ' ↓' : ' ↑') : '')

const visibleQueries = computed<AnalyticsQueryRow[]>(() => {
  const query = search.value.trim().toLowerCase()
  const rows = (data.value?.queries ?? []).filter(row => !query || row.query.toLowerCase().includes(query))
  const factor = sortDesc.value ? -1 : 1
  return [...rows].sort((a, b) => (a[sortKey.value] - b[sortKey.value]) * factor)
})

async function load() {
  if (!props.path) {
    error.value = 'Не указана страница'
    return
  }
  loading.value = true
  error.value = null
  try {
    data.value = await api.get<AnalyticsPageDetailsResponse>('/api/search-analytics/page', { query: { path: props.path } })
  } catch (e: any) {
    data.value = null
    error.value = e?.data?.statusMessage || e?.statusMessage || 'Не удалось загрузить аналитику страницы'
  } finally {
    loading.value = false
  }
  // v-show оставляет контейнер графика в DOM, поэтому после загрузки его можно инициализировать
  await nextTick()
  renderChart()
}

function renderChart() {
  if (!chartEl.value || !data.value) return
  if (!chart) chart = echarts.init(chartEl.value)

  const colors = chartThemeColors()
  const daily = data.value.daily
  const labels = daily.map((point) => {
    const [, m, d] = point.day.split('-')
    return `${d}.${m}`
  })

  const axisLabel = { color: colors.textMuted }
  const option: EChartsOption = {
    color: [colors.accent, colors.info],
    tooltip: {
      trigger: 'axis',
      backgroundColor: colors.tooltipBg,
      borderColor: colors.border,
      textStyle: { color: colors.textPrimary },
    },
    legend: { data: ['Клики', 'Показы'], textStyle: { color: colors.textSecondary }, top: 0 },
    grid: { left: 40, right: 44, top: 36, bottom: 24 },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: colors.border } },
      axisLabel,
    },
    yAxis: [
      { type: 'value', minInterval: 1, axisLabel, splitLine: { lineStyle: { color: colors.border } } },
      { type: 'value', minInterval: 1, axisLabel, splitLine: { show: false } },
    ],
    series: [
      { name: 'Клики', type: 'bar', data: daily.map(point => point.clicks), barMaxWidth: 14 },
      {
        name: 'Показы',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        showSymbol: false,
        data: daily.map(point => point.impressions),
      },
    ],
  }

  chart.setOption(option, true)
  chart.resize()
}

onMounted(() => {
  load()
  if (typeof ResizeObserver !== 'undefined' && chartEl.value) {
    resizeObserver = new ResizeObserver(() => chart?.resize())
    resizeObserver.observe(chartEl.value)
  }
})

watch(() => props.path, load)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  chart?.dispose()
  chart = null
})
</script>


<style lang="scss" scoped>
.details {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__content {
    padding: 16px 24px 40px;

    @media (max-width: 767.98px) {
      padding: 12px 16px 32px;
    }
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
}

.state {
  padding: 40px 0;
  text-align: center;
  color: var(--crm-text-muted);

  &--err {
    color: var(--crm-danger);
  }
}

.kpi {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;

  @media (max-width: 900px) {
    grid-template-columns: repeat(2, 1fr);
  }

  &__item {
    padding: 12px 14px;
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
  }

  &__label {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-weight: 600;
  }

  &__value {
    margin-top: 4px;
    font-size: var(--crm-text-xl);
    font-weight: 600;
    color: var(--crm-text-primary);
  }
}

.period {
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
}

.card {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  padding: 12px 14px;
  min-width: 0;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
    flex-wrap: wrap;
  }

  &__title {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
    margin-bottom: 8px;
  }

  &__head &__title {
    margin-bottom: 0;
  }
}

.muted {
  color: var(--crm-text-muted);
  font-weight: 400;
}

.chart {
  width: 100%;
  height: 280px;
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;

  @media (max-width: 1100px) {
    grid-template-columns: 1fr;
  }
}

.search {
  padding: 5px 10px;
  min-width: 200px;
  background: var(--crm-bg-base);
  border: 1px solid var(--crm-border-hover);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-primary);
  font-size: var(--crm-text-sm);
  outline: none;

  &:focus {
    border-color: var(--crm-border-focus);
  }
}

.table-wrap {
  overflow: auto;
  max-height: 560px;
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--crm-text-sm);

  th,
  td {
    padding: 7px 10px;
    text-align: left;
    border-bottom: 1px solid var(--crm-border);
    color: var(--crm-text-primary);
  }

  th {
    position: sticky;
    top: 0;
    background: var(--crm-bg-elevated);
    font-size: var(--crm-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--crm-text-muted);
    white-space: nowrap;
  }

  .num {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .sortable {
    cursor: pointer;
    user-select: none;

    &:hover {
      color: var(--crm-text-primary);
    }
  }

  .query {
    word-break: break-word;
  }

  .empty {
    text-align: center;
    color: var(--crm-text-muted);
    padding: 18px;
  }
}
</style>

