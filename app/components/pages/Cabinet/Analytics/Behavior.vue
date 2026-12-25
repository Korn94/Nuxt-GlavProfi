<!-- app/components/pages/Cabinet/Analytics/Behavior.vue -->
<!--
  Вкладка «Поведение» (/cabinet/analytics): вовлечённость, карта скролла,
  пути пользователей, проблемные клики и ошибки клиента.
  Только admin (страница /cabinet/analytics и префикс /api/search-analytics).

  Данные:
   - GET /api/search-analytics/behavior/overview — KPI, динамика, каналы, страницы, UX, ошибки;
   - GET /api/search-analytics/behavior/flow     — Sankey + переходы + маршруты (BehaviorFlow.vue);
   - GET /api/search-analytics/behavior/page     — карта кликов/скролла страницы (BehaviorPage.vue).
-->
<template>
  <div class="behavior">
    <!-- Период и обновление -->
    <div class="behavior__toolbar">
      <div class="behavior__periods">
        <button
          v-for="option in BEHAVIOR_PERIOD_OPTIONS"
          :key="option"
          type="button"
          class="behavior__period"
          :class="{ 'behavior__period--active': days === option }"
          @click="emit('update:days', option)"
        >{{ option }} дн.</button>
      </div>
      <span class="behavior__caption">Без визитов сотрудников (linked_user_id)</span>
      <button class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="anyLoading" @click="behavior.loadAll()">
        <Icon name="mdi:refresh" size="14" :class="{ spin: anyLoading }" />
        Обновить
      </button>
    </div>

    <div v-if="overviewError" class="notice notice--err">
      <Icon name="mdi:alert-circle-outline" size="18" />
      <div>{{ overviewError }}</div>
    </div>

    <div v-if="overviewLoading && !overview" class="behavior__state">Загрузка обзора поведения…</div>

    <template v-else-if="overview">
      <!-- Сводные показатели вовлечённости -->
      <div class="behavior__kpis">
        <div v-for="item in kpi" :key="item.label" class="behavior__kpi" :title="item.hint || undefined">
          <div class="behavior__kpi-label">{{ item.label }}</div>
          <div class="behavior__kpi-value" :class="item.tone ? `behavior__kpi-value--${item.tone}` : ''">
            {{ item.value }}
          </div>
        </div>
      </div>

      <!-- Динамика вовлечённости -->
      <div class="behavior__card">
        <div class="behavior__card-head">
          <div class="behavior__card-title">Вовлечённость по дням</div>
          <div class="behavior__card-sub">Визиты, вовлечённые визиты, обращения и просмотры страниц</div>
        </div>
        <div v-if="overview.daily.length" ref="chartEl" class="behavior__chart" />
        <div v-else class="behavior__empty">Нет данных за период</div>
      </div>

      <!-- Каналы -->
      <div class="behavior__card">
        <div class="behavior__card-head">
          <div class="behavior__card-title">Вовлечённость по каналам</div>
        </div>
        <div v-if="!overview.channels.length" class="behavior__empty">Пока нет данных за период</div>
        <div v-else class="behavior__table-wrap">
          <table class="behavior__table">
            <thead>
              <tr>
                <th>Канал</th>
                <th class="num">Визиты</th>
                <th class="num" title="Доля вовлечённых: ≥ 15 с активного времени, ≥ 2 страниц или обращение">Вовлечённость</th>
                <th class="num">Ср. время</th>
                <th class="num">Отказы</th>
                <th class="num">Конверсия</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in overview.channels" :key="row.channel">
                <td>{{ row.channelLabel }}</td>
                <td class="num">{{ fmt(row.visits) }}</td>
                <td class="num">{{ row.engagedRate }}%</td>
                <td class="num">{{ formatSeconds(row.avgSeconds) }}</td>
                <td class="num" :class="{ warn: row.bounceRate >= 60 }">{{ row.bounceRate }}%</td>
                <td class="num">{{ row.conversionRate }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Страницы: поведение и качество -->
      <div class="behavior__card">
        <div class="behavior__card-head">
          <div class="behavior__card-title">Страницы: вовлечённость и качество</div>
          <div class="behavior__card-sub">Кнопка «Карта» — тепловая карта кликов, карта скролла и поля форм страницы</div>
        </div>
        <div v-if="!overview.pages.length" class="behavior__empty">Пока нет данных за период</div>
        <div v-else class="behavior__table-wrap">
          <table class="behavior__table">
            <thead>
              <tr>
                <th>Страница</th>
                <th class="num">Просм.</th>
                <th class="num">Время</th>
                <th class="num" title="Средняя глубина скролла">Скролл</th>
                <th class="num" title="Доля просмотров, дошедших до 50% / 75%">50% / 75%</th>
                <th class="num">Выходы</th>
                <th class="num" title="Rage clicks — серии частых кликов">Rage</th>
                <th class="num" title="Dead clicks — клики без реакции страницы">Dead</th>
                <th class="num" title="Ошибки клиента (JS)">Ошибки</th>
                <th class="num"></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in overview.pages"
                :key="row.path"
                :class="{ 'behavior__row--active': pagePath === row.path }"
              >
                <td class="path">{{ row.path }}</td>
                <td class="num">{{ fmt(row.views) }}</td>
                <td class="num">{{ formatSeconds(row.avgSeconds) }}</td>
                <td class="num" :class="{ warn: row.views > 0 && row.avgScroll < 25 }">{{ row.avgScroll }}%</td>
                <td class="num">{{ row.scroll50Rate }}% / {{ row.scroll75Rate }}%</td>
                <td class="num" :class="{ danger: row.views > 0 && row.exitRate >= 65 }">{{ row.exitRate }}%</td>
                <td class="num" :class="{ danger: row.rageClicks > 0 }">{{ row.rageClicks || '—' }}</td>
                <td class="num" :class="{ warn: row.deadClicks > 0 }">{{ row.deadClicks || '—' }}</td>
                <td class="num" :class="{ danger: row.errors > 0 }">{{ row.errors || '—' }}</td>
                <td class="num">
                  <button
                    class="crm-btn crm-btn--ghost crm-btn--sm"
                    :disabled="pageLoading && pagePath === row.path"
                    title="Карта кликов, скролла и поля форм"
                    @click="openPage(row.path)"
                  >
                    <Icon name="mdi:map-marker-radius-outline" size="14" />
                    Карта
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Детализация выбранной страницы -->
      <div class="behavior__card">
        <div class="behavior__page-head">
          <div class="behavior__card-head">
            <div class="behavior__card-title">Поведение страницы</div>
            <div class="behavior__card-sub">Тепловая карта кликов, карта скролла по секциям, поля форм и ошибки</div>
          </div>
          <div class="behavior__page-controls">
            <select class="behavior__select" :value="pagePath || ''" @change="onPageSelect">
              <option value="" disabled>Выберите страницу…</option>
              <option v-for="row in pageOptions" :key="row.path" :value="row.path">{{ row.path }}</option>
            </select>
            <div class="behavior__devices">
              <button
                v-for="item in DEVICE_OPTIONS"
                :key="item.value"
                type="button"
                class="behavior__device"
                :class="{ 'behavior__device--active': pageDevice === item.value }"
                @click="setDevice(item.value)"
              >{{ item.label }}</button>
            </div>
          </div>
        </div>
        <div v-if="!pagePath" class="behavior__empty">Выберите страницу в таблице выше или в списке</div>
        <PagesCabinetAnalyticsBehaviorPage
          v-else
          :data="pageData"
          :loading="pageLoading"
          :error="pageError"
        />
      </div>

      <!-- Проблемные клики -->
      <div class="behavior__card">
        <div class="behavior__card-head">
          <div class="behavior__card-title">Проблемные клики (rage / dead)</div>
          <div class="behavior__card-sub">
            Rage — ≥ 3 клика за 1 с в одну точку; dead — клик без реакции страницы. Это диагностика, не вовлечение
          </div>
        </div>
        <div v-if="!overview.uxTargets.length" class="behavior__empty">Проблемных кликов за период нет</div>
        <div v-else class="behavior__table-wrap">
          <table class="behavior__table">
            <thead>
              <tr>
                <th>Тип</th>
                <th>Цель</th>
                <th class="num">Событий</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in overview.uxTargets" :key="`${row.type}:${row.target}`">
                <td>
                  <span class="pill" :class="row.type === 'rage_click' ? 'pill--danger' : 'pill--warning'">
                    {{ row.type === 'rage_click' ? 'rage' : 'dead' }}
                  </span>
                </td>
                <td>{{ row.target }}</td>
                <td class="num">{{ fmt(row.total) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Ошибки клиента -->
      <div class="behavior__card">
        <div class="behavior__card-head">
          <div class="behavior__card-title">
            Ошибки клиента
            <span class="behavior__chip">
              {{ fmt(overview.totals.errorsCount) }} срабатываний · {{ fmt(overview.totals.errorsUnique) }} уникальных
            </span>
          </div>
          <div class="behavior__card-sub">
            window.onerror / unhandledrejection на публичных страницах (свои домены, без query-строк)
          </div>
        </div>
        <div v-if="!overview.errors.length" class="behavior__empty">Ошибок клиента за период нет</div>
        <div v-else class="behavior__table-wrap">
          <table class="behavior__table">
            <thead>
              <tr>
                <th>Ошибка</th>
                <th class="num">Срабатываний</th>
                <th class="num">Визитов</th>
                <th>Страницы</th>
                <th>Браузеры</th>
                <th>Последняя</th>
                <th>Визит</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in overview.errors" :key="row.fingerprint">
                <td class="behavior__error-msg">
                  <div>{{ row.message }}</div>
                  <div v-if="row.source" class="behavior__sub">{{ row.source }}</div>
                </td>
                <td class="num">{{ fmt(row.count) }}</td>
                <td class="num">{{ fmt(row.sessions) }}</td>
                <td class="behavior__wrap">{{ row.paths.join(', ') || '—' }}</td>
                <td>{{ row.browsers.join(', ') || '—' }}</td>
                <td>{{ formatFullDateTime(row.lastSeenAt) }}</td>
                <td>
                  <span v-if="row.lastSessionId" class="behavior__sub" :title="row.lastSessionId">
                    #{{ shortSessionId(row.lastSessionId) }}
                  </span>
                  <NuxtLink to="/cabinet/online" class="behavior__link">Онлайн →</NuxtLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- Пути пользователей -->
    <PagesCabinetAnalyticsBehaviorFlow :flow="flow" :loading="flowLoading" :error="flowError" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ECharts, EChartsOption } from 'echarts'
import { echarts } from '~/lib/echarts'
import type { BehaviorOverviewResponse } from 'shared/types/behavior'
import { useOnlineFormatters } from '../Online/composables/useOnlineFormatters'
import { buildDailySeries, chartThemeColors } from '../Online/composables/useEchartsTheme'
import { shortSessionId } from '../Online/composables/useAnalyticsRoute'
import {
  BEHAVIOR_PERIOD_OPTIONS,
  useAnalyticsBehavior,
  type BehaviorDeviceFilter
} from './composables/useAnalyticsBehavior'

const props = defineProps<{ days: number }>()
const emit = defineEmits<{ 'update:days': [value: number] }>()

const { formatNumber, formatSeconds, formatFullDateTime } = useOnlineFormatters()
const fmt = (value: number) => formatNumber(value)

const behavior = useAnalyticsBehavior()
const overview = computed<BehaviorOverviewResponse | null>(() => behavior.overview.value)
const flow = computed(() => behavior.flow.value)
const pagePath = computed(() => behavior.pagePath.value)
const pageDevice = computed(() => behavior.pageDevice.value)
const pageData = computed(() => behavior.pageData.value)

const overviewLoading = computed(() => behavior.overviewLoading.value)
const flowLoading = computed(() => behavior.flowLoading.value)
const pageLoading = computed(() => behavior.pageLoading.value)
const overviewError = computed(() => behavior.overviewError.value)
const flowError = computed(() => behavior.flowError.value)
const pageError = computed(() => behavior.pageError.value)
const anyLoading = computed(() => overviewLoading.value || flowLoading.value || pageLoading.value)

const DEVICE_OPTIONS: Array<{ value: BehaviorDeviceFilter; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'desktop', label: 'ПК' },
  { value: 'mobile', label: 'Мобильные' },
  { value: 'tablet', label: 'Планшеты' }
]

/** Список страниц для выбора: топ из обзора + выбранная страница, если её нет в топе */
const pageOptions = computed<Array<{ path: string }>>(() => {
  const rows: Array<{ path: string }> = [...(overview.value?.pages || [])]
  const current = behavior.pagePath.value
  if (current && !rows.some(row => row.path === current)) rows.unshift({ path: current })
  return rows
})

function openPage(path: string) {
  behavior.loadPage(path)
}

function onPageSelect(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value) behavior.loadPage(value)
}

function setDevice(device: BehaviorDeviceFilter) {
  if (behavior.pageDevice.value === device) return
  behavior.pageDevice.value = device
  if (behavior.pagePath.value) behavior.loadPage()
}

// Синхронизация периода с родительской страницей (вкладка /cabinet/analytics)
watch(() => props.days, (value) => {
  behavior.days.value = value
  behavior.loadAll()
}, { immediate: true })

const kpi = computed(() => {
  const t = overview.value?.totals
  if (!t) return []
  return [
    { label: 'Визиты', value: fmt(t.visits) },
    { label: 'Вовлечённость', value: `${t.engagedRate}%`, hint: 'Доля визитов с активным временем ≥ 15 с, ≥ 2 страниц или обращением' },
    { label: 'Вовлечённых визитов', value: fmt(t.engagedVisits) },
    { label: 'Ср. время', value: formatSeconds(t.avgSeconds) },
    { label: 'Ср. страниц', value: String(t.avgPages) },
    { label: 'Обращения', value: fmt(t.conversions) },
    { label: 'Конверсия', value: `${t.conversionRate}%` },
    { label: 'Отказы', value: `${t.bounceRate}%`, tone: t.bounceRate >= 60 ? 'danger' : undefined },
    { label: 'Доскролл до 50%', value: `${t.scroll50Rate}%`, hint: 'Доля просмотров страниц, дошедших до половины' },
    { label: 'Доскролл до 75%', value: `${t.scroll75Rate}%` },
    { label: 'До конца (100%)', value: `${t.scroll100Rate}%` },
    { label: 'Взаимодействие', value: `${t.interactionRate}%`, hint: 'Визиты с CTA, формой, звонком, мессенджером или полем формы' },
    { label: 'Rage clicks', value: fmt(t.rageClicks), tone: t.rageClicks > 0 ? 'danger' : undefined },
    { label: 'Dead clicks', value: fmt(t.deadClicks), tone: t.deadClicks > 0 ? 'warn' : undefined },
    { label: 'Ошибки клиента', value: fmt(t.errorsCount), hint: `${fmt(t.errorsUnique)} уникальных`, tone: t.errorsCount > 0 ? 'warn' : undefined }
  ]
})

// ── График «Вовлечённость по дням» ────────────────────────────────────────
const chartEl = ref<HTMLElement | null>(null)
let chart: ECharts | null = null
let resizeObserver: ResizeObserver | null = null

function renderChart() {
  if (!chartEl.value || !overview.value) return
  if (!chart) chart = echarts.init(chartEl.value)

  const colors = chartThemeColors()
  const { labels, series } = buildDailySeries(overview.value.daily, [
    'visits', 'engagedVisits', 'conversions', 'pageviews'
  ])
  const axisLabel = { color: colors.textMuted }

  const option: EChartsOption = {
    color: [colors.accent, colors.success, colors.warning],
    tooltip: {
      trigger: 'axis',
      backgroundColor: colors.tooltipBg,
      borderColor: colors.border,
      textStyle: { color: colors.textPrimary }
    },
    legend: {
      data: ['Визиты', 'Вовлечённые', 'Обращения', 'Просмотры'],
      textStyle: { color: colors.textSecondary },
      top: 0
    },
    grid: { left: 44, right: 52, top: 36, bottom: 24 },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: colors.border } },
      axisLabel
    },
    yAxis: [
      { type: 'value', minInterval: 1, axisLabel, splitLine: { lineStyle: { color: colors.border } } },
      { type: 'value', minInterval: 1, axisLabel, splitLine: { show: false } }
    ],
    series: [
      { name: 'Визиты', type: 'bar', data: series.visits, barMaxWidth: 12 },
      { name: 'Вовлечённые', type: 'line', smooth: true, showSymbol: false, data: series.engagedVisits },
      { name: 'Обращения', type: 'line', smooth: true, showSymbol: false, data: series.conversions },
      {
        name: 'Просмотры',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        showSymbol: false,
        data: series.pageviews
      }
    ]
  }

  chart.setOption(option, true)
  chart.resize()

  if (!resizeObserver && typeof ResizeObserver !== 'undefined' && chartEl.value) {
    resizeObserver = new ResizeObserver(() => chart?.resize())
    resizeObserver.observe(chartEl.value)
  }
}

watch(overview, async () => {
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
.behavior {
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
    grid-template-columns: repeat(5, 1fr);
    gap: 10px;

    @media (max-width: 1300px) { grid-template-columns: repeat(3, 1fr); }
    @media (max-width: 700px) { grid-template-columns: repeat(2, 1fr); }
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

    &--warn { color: var(--crm-warning); }
    &--danger { color: var(--crm-danger); }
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
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  &__card-sub {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__chip {
    font-size: var(--crm-text-xs);
    font-weight: 500;
    color: var(--crm-text-secondary);
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: 999px;
    padding: 1px 8px;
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
      vertical-align: middle;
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

    td { color: var(--crm-text-primary); }

    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .path { font-family: var(--crm-font-mono); font-size: var(--crm-text-sm); }
    .warn { color: var(--crm-warning); }
    .danger { color: var(--crm-danger); }
    .wrap { white-space: normal; max-width: 260px; }
  }

  &__row--active td { background: var(--crm-accent-dim); }

  &__page-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--crm-border);
    padding-right: 14px;

    .behavior__card-head { border-bottom: none; flex: 1; min-width: 220px; }
  }

  &__page-controls {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 8px 0;
  }

  &__select {
    max-width: 320px;
    padding: 6px 10px;
    background: var(--crm-bg-base);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    outline: none;
  }

  &__devices {
    display: inline-flex;
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    overflow: hidden;
  }

  &__device {
    padding: 5px 10px;
    background: transparent;
    border: none;
    border-right: 1px solid var(--crm-border);
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-xs);
    cursor: pointer;

    &:last-child { border-right: none; }

    &--active {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
      font-weight: 600;
    }
  }

  &__error-msg {
    white-space: normal;
    max-width: 460px;

    > div:first-child {
      font-family: var(--crm-font-mono);
      font-size: var(--crm-text-xs);
      color: var(--crm-text-primary);
      word-break: break-word;
    }
  }

  &__sub {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    font-family: var(--crm-font-mono);
    word-break: break-all;
  }

  &__link {
    display: inline-block;
    margin-left: 6px;
    font-size: var(--crm-text-xs);
    color: var(--crm-accent);
    text-decoration: none;

    &:hover { text-decoration: underline; }
  }
}

.pill {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: var(--crm-text-xs);
  font-weight: 600;
  line-height: 1.5;

  &--danger { background: var(--crm-danger-dim); color: var(--crm-danger); }
  &--warning { background: var(--crm-warning-dim); color: var(--crm-warning); }
}

.spin {
  animation: behavior-spin 1s linear infinite;
}

@keyframes behavior-spin {
  to { transform: rotate(360deg); }
}
</style>

