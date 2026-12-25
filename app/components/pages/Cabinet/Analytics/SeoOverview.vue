<!-- app/components/pages/Cabinet/Analytics/SeoOverview.vue -->
<!--
  Вкладка «SEO + поведение»: сквозная таблица страниц (Яндекс × онлайн),
  сводные KPI и дневной график «Яндекс ↔ сайт».
  Данные: GET /api/search-analytics/overview?days=…
-->
<template>
  <div class="seo">
    <div class="seo__toolbar">
      <div class="seo__periods">
        <button
          v-for="option in SEO_PERIOD_OPTIONS"
          :key="option"
          type="button"
          class="seo__period"
          :class="{ 'seo__period--active': days === option }"
          @click="emit('update:days', option)"
        >
          {{ option }} дн.
        </button>
      </div>
      <span v-if="overview" class="seo__caption">
        Данные Яндекса: {{ formatDate(overview.lastYandexDate) }} · окно {{ overview.windowDays }} дн. ·
        без визитов сотрудников
      </span>
      <button class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="loading" @click="emit('refresh')">
        <Icon name="mdi:refresh" size="14" :class="{ spin: loading }" />
        Обновить
      </button>
    </div>

    <div v-if="error" class="notice notice--err">
      <Icon name="mdi:alert-circle-outline" size="18" />
      <div>{{ error }}</div>
    </div>

    <div v-if="loading && !overview" class="seo__state">Загрузка сквозной аналитики…</div>

    <template v-else-if="overview">
      <!-- Сводные показатели -->
      <div class="seo__kpis">
        <div v-for="item in kpi" :key="item.label" class="seo__kpi" :title="item.hint || undefined">
          <div class="seo__kpi-label">{{ item.label }}</div>
          <div class="seo__kpi-value">{{ item.value }}</div>
        </div>
      </div>

      <!-- График Яндекс ↔ сайт -->
      <div class="seo__card">
        <div class="seo__card-head">
          <div class="seo__card-title">Яндекс ↔ сайт по дням</div>
          <div class="seo__card-sub">Клики/показы из поиска (левая/правая ось) и визиты/обращения на сайте</div>
        </div>
        <div v-if="overview.daily.length" ref="chartEl" class="seo__chart" />
        <div v-else class="seo__empty">Нет данных для графика за период</div>
      </div>

      <!-- Сквозная таблица страниц -->
      <div class="seo__card">
        <div class="seo__table-toolbar">
          <input v-model="search" class="seo__search" type="search" placeholder="Поиск по адресу страницы…">
          <label class="seo__check">
            <input v-model="onlyYandex" type="checkbox">
            Только с данными Яндекса
          </label>
          <label class="seo__check">
            <input v-model="onlyOrganic" type="checkbox">
            Только с органикой
          </label>
          <span class="seo__count">{{ visibleRows.length }} из {{ overview.rows.length }}</span>
        </div>
        <div v-if="!visibleRows.length" class="seo__empty">Ничего не найдено</div>
        <div v-else class="seo__table-wrap">
          <table class="seo__table">
            <thead>
              <tr>
                <th>Страница</th>
                <th class="num sortable" title="Показы в поиске" @click="sortBy('impressions')">Показы{{ arrow('impressions') }}</th>
                <th class="num sortable" title="Клики из поиска" @click="sortBy('clicks')">Клики{{ arrow('clicks') }}</th>
                <th class="num sortable" title="CTR = клики / показы" @click="sortBy('ctr')">CTR{{ arrow('ctr') }}</th>
                <th class="num sortable" title="Средняя позиция (взвешена по показам)" @click="sortBy('position')">Поз.{{ arrow('position') }}</th>
                <th class="num sortable" title="Число поисковых запросов" @click="sortBy('queries')">Запр.{{ arrow('queries') }}</th>
                <th class="num sortable" title="Просмотры страницы на сайте" @click="sortBy('views')">Просм.{{ arrow('views') }}</th>
                <th class="num sortable" title="Визиты, начавшиеся на этой странице" @click="sortBy('landingVisits')">Визиты{{ arrow('landingVisits') }}</th>
                <th class="num sortable" title="Визиты с входом из органики Яндекса" @click="sortBy('organicVisits')">Органика{{ arrow('organicVisits') }}</th>
                <th class="num sortable" title="Доля кликов Яндекса, дошедших до сайта (орг. визиты / клики)" @click="sortBy('organicCaptureRate')">Дошло{{ arrow('organicCaptureRate') }}</th>
                <th class="num sortable" title="Среднее активное время на странице" @click="sortBy('avgSeconds')">Время{{ arrow('avgSeconds') }}</th>
                <th class="num sortable" title="Средняя глубина скролла" @click="sortBy('avgScroll')">Скролл{{ arrow('avgScroll') }}</th>
                <th class="num sortable" title="Обращения (звонок/мессенджер/email/заявка)" @click="sortBy('conversions')">Обращ.{{ arrow('conversions') }}</th>
                <th class="num sortable" title="Конверсия визитов, начавшихся на странице" @click="sortBy('conversionRate')">Конв.{{ arrow('conversionRate') }}</th>
                <th class="num sortable" title="Отказы среди визитов, начавшихся на странице" @click="sortBy('bounceRate')">Отказы{{ arrow('bounceRate') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in visibleRows"
                :key="row.path"
                :class="{ 'row--link': row.hasYandex }"
                :title="row.hasYandex ? 'Открыть аналитику страницы' : 'Нет данных Яндекса'"
                @click="row.hasYandex && emit('open', row.path)"
              >
                <td class="path">{{ row.path }}</td>
                <td class="num">{{ row.impressions ? fmt(row.impressions) : '—' }}</td>
                <td class="num">{{ row.clicks ? fmt(row.clicks) : '—' }}</td>
                <td class="num">{{ row.impressions ? `${row.ctr}%` : '—' }}</td>
                <td class="num">{{ row.impressions ? row.position : '—' }}</td>
                <td class="num">{{ row.hasYandex ? fmt(row.queries) : '—' }}</td>
                <td class="num">{{ row.views ? fmt(row.views) : '—' }}</td>
                <td class="num">{{ row.landingVisits ? fmt(row.landingVisits) : '—' }}</td>
                <td class="num">{{ row.organicVisits ? fmt(row.organicVisits) : '—' }}</td>
                <td class="num" :class="{ warn: row.clicks >= 20 && row.organicCaptureRate < 50 }">
                  {{ row.clicks ? `${row.organicCaptureRate}%` : '—' }}
                </td>
                <td class="num">{{ row.views ? formatSeconds(row.avgSeconds) : '—' }}</td>
                <td class="num" :class="{ warn: row.views > 0 && row.avgScroll < 25 }">
                  {{ row.views ? `${row.avgScroll}%` : '—' }}
                </td>
                <td class="num">{{ row.conversions ? fmt(row.conversions) : '—' }}</td>
                <td class="num">{{ row.landingVisits ? `${row.conversionRate}%` : '—' }}</td>
                <td class="num" :class="{ danger: row.landingVisits > 0 && row.bounceRate >= 65 }">
                  {{ row.landingVisits ? `${row.bounceRate}%` : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ECharts, EChartsOption } from 'echarts'
import { echarts } from '~/lib/echarts'
import type { AnalyticsOverviewResponse, AnalyticsOverviewRow } from 'shared/types/analytics'
import { useOnlineFormatters } from '../Online/composables/useOnlineFormatters'
import { chartThemeColors } from '../Online/composables/useEchartsTheme'
import { SEO_PERIOD_OPTIONS } from './composables/useAnalyticsSeo'

const props = defineProps<{
  overview: AnalyticsOverviewResponse | null
  loading: boolean
  error: string | null
  days: number
}>()

const emit = defineEmits<{
  'update:days': [value: number]
  refresh: []
  open: [path: string]
}>()

const { formatNumber, formatSeconds } = useOnlineFormatters()
const fmt = (value: number) => formatNumber(value)

function formatDate(date: string | null): string {
  if (!date) return '—'
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}

const kpi = computed(() => {
  const t = props.overview?.totals
  if (!t) return []
  return [
    { label: 'Показы в поиске', value: fmt(t.impressions), hint: 'Показы сайта в поисковой выдаче Яндекса' },
    { label: 'Клики из поиска', value: fmt(t.clicks) },
    { label: 'CTR', value: `${t.ctr}%` },
    { label: 'Ср. позиция', value: String(t.position) },
    { label: 'Просмотры на сайте', value: fmt(t.views) },
    { label: 'Визиты с входа', value: fmt(t.landingVisits) },
    { label: 'Органика Яндекса', value: fmt(t.organicVisits) },
    { label: 'Дошло до сайта', value: `${t.organicCaptureRate}%`, hint: 'Доля кликов Яндекса, дошедших до сайта (орг. визиты / клики)' },
    { label: 'Обращения', value: fmt(t.conversions) },
    { label: 'Конверсия', value: `${t.conversionRate}%` },
    { label: 'Отказы', value: `${t.bounceRate}%` },
    { label: 'Ср. скролл', value: `${t.avgScroll}%` },
  ]
})

// ── Таблица страниц: поиск, фильтры, сортировка ──────────────────────────
const search = ref('')
const onlyYandex = ref(false)
const onlyOrganic = ref(false)

type SortKey =
  | 'impressions' | 'clicks' | 'ctr' | 'position' | 'queries'
  | 'views' | 'landingVisits' | 'organicVisits' | 'organicCaptureRate'
  | 'avgSeconds' | 'avgScroll' | 'conversions' | 'conversionRate' | 'bounceRate'
const sortKey = ref<SortKey>('impressions')
const sortDesc = ref(true)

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

const visibleRows = computed<AnalyticsOverviewRow[]>(() => {
  const query = search.value.trim().toLowerCase()
  const rows = (props.overview?.rows ?? []).filter((row) => {
    if (onlyYandex.value && !row.hasYandex) return false
    if (onlyOrganic.value && row.organicVisits <= 0) return false
    return !query || row.path.toLowerCase().includes(query)
  })
  const factor = sortDesc.value ? -1 : 1
  return [...rows].sort((a, b) => (a[sortKey.value] - b[sortKey.value]) * factor)
})

// ── График «Яндекс ↔ сайт по дням» ───────────────────────────────────────
const chartEl = ref<HTMLElement | null>(null)
let chart: ECharts | null = null
let resizeObserver: ResizeObserver | null = null

function renderChart() {
  if (!chartEl.value || !props.overview) return
  if (!chart) chart = echarts.init(chartEl.value)

  const colors = chartThemeColors()
  const daily = props.overview.daily
  const labels = daily.map((point) => {
    const [, m, d] = point.day.split('-')
    return `${d}.${m}`
  })
  const axisLabel = { color: colors.textMuted }

  const option: EChartsOption = {
    color: [colors.accent, colors.success, colors.warning, colors.info],
    tooltip: {
      trigger: 'axis',
      backgroundColor: colors.tooltipBg,
      borderColor: colors.border,
      textStyle: { color: colors.textPrimary },
    },
    legend: {
      data: ['Клики Яндекса', 'Визиты сайта', 'Обращения', 'Показы'],
      textStyle: { color: colors.textSecondary },
      top: 0,
    },
    grid: { left: 44, right: 52, top: 36, bottom: 24 },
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
      { name: 'Клики Яндекса', type: 'bar', data: daily.map(p => p.yandexClicks), barMaxWidth: 12 },
      { name: 'Визиты сайта', type: 'line', smooth: true, showSymbol: false, data: daily.map(p => p.visits) },
      { name: 'Обращения', type: 'line', smooth: true, showSymbol: false, data: daily.map(p => p.conversions) },
      {
        name: 'Показы',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        showSymbol: false,
        data: daily.map(p => p.yandexImpressions),
      },
    ],
  }

  chart.setOption(option, true)
  chart.resize()

  if (!resizeObserver && typeof ResizeObserver !== 'undefined' && chartEl.value) {
    resizeObserver = new ResizeObserver(() => chart?.resize())
    resizeObserver.observe(chartEl.value)
  }
}

watch(() => props.overview, async () => {
  await nextTick()
  renderChart()
})

onMounted(async () => {
  await nextTick()
  renderChart()
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  chart?.dispose()
  chart = null
})
</script>

<style lang="scss" scoped>
.seo {
  display: flex;
  flex-direction: column;
  gap: 14px;

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  &__periods {
    display: inline-flex;
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    overflow: hidden;
  }

  &__period {
    padding: 5px 12px;
    background: transparent;
    border: none;
    border-right: 1px solid var(--crm-border);
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-sm);
    cursor: pointer;
    transition: var(--crm-transition);

    &:last-child { border-right: none; }

    &--active {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
      font-weight: 600;
    }
  }

  &__caption {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__state {
    padding: 40px 0;
    text-align: center;
    color: var(--crm-text-muted);
  }

  &__kpis {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 10px;

    @media (max-width: 1300px) { grid-template-columns: repeat(4, 1fr); }
    @media (max-width: 900px) { grid-template-columns: repeat(3, 1fr); }
    @media (max-width: 600px) { grid-template-columns: repeat(2, 1fr); }
  }

  &__kpi {
    padding: 10px 12px;
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
  }

  &__kpi-label {
    font-size: 11px;
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-weight: 600;
  }

  &__kpi-value {
    margin-top: 4px;
    font-size: var(--crm-text-lg);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__card {
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    overflow: hidden;
  }

  &__card-head {
    padding: 10px 14px;
    border-bottom: 1px solid var(--crm-border);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__card-title {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__card-sub {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__chart {
    width: 100%;
    height: 300px;
    padding: 8px 6px 4px;
  }

  &__empty {
    padding: 22px 14px;
    text-align: center;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }

  &__table-toolbar {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--crm-border);
    flex-wrap: wrap;
  }

  &__search {
    flex: 1;
    min-width: 200px;
    max-width: 360px;
    padding: 6px 10px;
    background: var(--crm-bg-base);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    outline: none;

    &:focus { border-color: var(--crm-border-focus); }
  }

  &__check {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
    cursor: pointer;
    user-select: none;
  }

  &__count {
    margin-left: auto;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__table-wrap {
    overflow-x: auto;
  }

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--crm-text-sm);

    th,
    td {
      padding: 8px 10px;
      text-align: left;
      border-bottom: 1px solid var(--crm-border);
      white-space: nowrap;
    }

    th {
      font-size: var(--crm-text-xs);
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--crm-text-muted);
      background: var(--crm-bg-elevated);
    }

    tbody tr:last-child td { border-bottom: none; }

    td {
      color: var(--crm-text-primary);
      vertical-align: middle;
    }

    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    .sortable {
      cursor: pointer;
      user-select: none;

      &:hover { color: var(--crm-text-primary); }
    }

    .path {
      font-family: var(--crm-font-mono);
      font-size: var(--crm-text-sm);
    }

    .warn { color: var(--crm-warning); }
    .danger { color: var(--crm-danger); }
  }
}

.row--link {
  cursor: pointer;

  &:hover td { background: var(--crm-bg-overlay); }

  .path { color: var(--crm-accent); }
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--crm-radius-md);
  border: 1px solid var(--crm-border);
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
  line-height: 1.5;

  &--err {
    background: var(--crm-danger-dim);
    border-color: var(--crm-danger);
  }
}

.spin {
  animation: seo-spin 1s linear infinite;
}

@keyframes seo-spin {
  to { transform: rotate(360deg); }
}
</style>
