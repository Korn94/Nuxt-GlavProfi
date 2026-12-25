<!-- app/components/pages/Cabinet/Analytics/BehaviorFlow.vue -->
<!-- Пути пользователей: Sankey (вход → страницы → выход), топ переходов, частые маршруты. -->
<template>
  <div class="flow">
    <div class="flow__card">
      <div class="flow__head">
        <div class="flow__title">Пути пользователей</div>
        <div class="flow__sub">
          Переходы между страницами внутри визита. Топ-8 страниц, остальные — «Другие страницы»
        </div>
      </div>

      <div v-if="error" class="notice notice--err">
        <Icon name="mdi:alert-circle-outline" size="18" />
        <div>{{ error }}</div>
      </div>
      <div v-else-if="loading && !flow" class="flow__empty">Загрузка путей пользователей…</div>
      <div v-else-if="flow && !flow.links.length && !flow.journeys.length" class="flow__empty">
        Пока нет визитов с несколькими страницами за период
      </div>
      <template v-else-if="flow">
        <div v-if="chartLinks.length" ref="chartEl" class="flow__chart" />
        <div v-if="chartError" class="notice notice--err flow__notice">
          <Icon name="mdi:alert-circle-outline" size="18" />
          <div>Не удалось построить схему путей — переходы и маршруты ниже</div>
        </div>
        <div v-if="flow.sessionsWithPath || droppedLinks" class="flow__caption">
          Визитов с 2+ просмотрами: {{ formatNumber(flow.sessionsWithPath) }}
          <template v-if="droppedLinks">
            · вне схемы (обратные переходы): {{ formatNumber(droppedLinks) }}
            / {{ formatNumber(flow.droppedSessions || 0) }} визитов — полностью в «Топ переходов»
          </template>
        </div>
      </template>
    </div>

    <div v-if="flow && flow.transitions.length" class="flow__card">
      <div class="flow__head">
        <div class="flow__title">Топ переходов</div>
      </div>
      <div class="flow__table-wrap">
        <table class="flow__table">
          <thead>
            <tr>
              <th>Откуда</th>
              <th>Куда</th>
              <th class="num">Визитов</th>
              <th class="num" title="Доля от всех переходов с этой страницы">Доля</th>
              <th class="num">С обращением</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in flow.transitions" :key="`${row.from}→${row.to}`">
              <td class="path">{{ row.from }}</td>
              <td class="path">{{ row.to }}</td>
              <td class="num">{{ formatNumber(row.sessions) }}</td>
              <td class="num">{{ row.share }}%</td>
              <td class="num">{{ formatNumber(row.conversions) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="flow && flow.journeys.length" class="flow__card">
      <div class="flow__head">
        <div class="flow__title">Частые маршруты</div>
        <div class="flow__sub">Длинные цепочки схлопнуты: вход → вторая страница → … → выход</div>
      </div>
      <div class="flow__table-wrap">
        <table class="flow__table">
          <thead>
            <tr>
              <th>Маршрут</th>
              <th class="num">Визитов</th>
              <th class="num">С обращением</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in flow.journeys" :key="row.steps.join('→')">
              <td class="path">{{ row.steps.join(' → ') }}</td>
              <td class="num">{{ formatNumber(row.sessions) }}</td>
              <td class="num">{{ formatNumber(row.conversions) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ECharts, EChartsOption } from 'echarts'
import { echarts } from '~/lib/echarts'
import type { BehaviorFlowResponse } from 'shared/types/behavior'
import { breakFlowCycles } from 'shared/utils/behavior'
import { useOnlineFormatters } from '../Online/composables/useOnlineFormatters'
import { chartThemeColors } from '../Online/composables/useEchartsTheme'

const props = defineProps<{
  flow: BehaviorFlowResponse | null
  loading: boolean
  error: string | null
}>()

const { formatNumber } = useOnlineFormatters()

const chartEl = ref<HTMLElement | null>(null)
let chart: ECharts | null = null
let resizeObserver: ResizeObserver | null = null
const chartError = ref(false)

const labelMap = computed(() => {
  const map = new Map<string, string>()
  for (const node of props.flow?.nodes || []) map.set(node.id, node.label)
  return map
})

/**
 * Связи для Sankey: ECharts принимает только DAG, поэтому дополнительно
 * разрываем циклы на клиенте (страховка, если сервер вернул обратные переходы)
 */
const chartLinks = computed(() => breakFlowCycles(props.flow?.links || []).links)

/** Сколько связей не попало на схему (обратные переходы) */
const droppedLinks = computed(() => Number(props.flow?.droppedLinks) || 0)

function shortLabel(id: string): string {
  const label = labelMap.value.get(id) || id
  const clean = label.replace(/^https?:\/\/[^/]+/i, '') || '/'
  return clean.length > 28 ? `${clean.slice(0, 25)}…` : clean
}

/** Наблюдать за размером контейнера (элемент пересоздаётся при v-if) */
function observeResize(el: HTMLElement) {
  if (typeof ResizeObserver === 'undefined') return
  if (!resizeObserver) resizeObserver = new ResizeObserver(() => chart?.resize())
  resizeObserver.disconnect()
  resizeObserver.observe(el)
}

/** Сбросить инстанс графика (контейнер скрыт или данных нет) */
function disposeChart() {
  resizeObserver?.disconnect()
  chart?.dispose()
  chart = null
}

function renderChart() {
  const flow = props.flow
  const links = chartLinks.value

  try {
    if (!chartEl.value || !flow || !links.length) {
      disposeChart()
      chartError.value = false
      return
    }
    if (!chart) chart = echarts.init(chartEl.value)

    const colors = chartThemeColors()
    const labels = labelMap.value

    // Sankey требует, чтобы все узлы связей были в data: берём только связанные,
    // а неизвестные серверу id (если такие пришли) добавляем как есть
    const linkNodeIds = new Set<string>()
    for (const link of links) {
      linkNodeIds.add(link.from)
      linkNodeIds.add(link.to)
    }
    const knownIds = new Set(flow.nodes.map(node => node.id))
    const data = [
      ...flow.nodes.filter(node => linkNodeIds.has(node.id)).map(node => ({ name: node.id })),
      ...[...linkNodeIds].filter(id => !knownIds.has(id)).map(id => ({ name: id }))
    ]

    const option: EChartsOption = {
      tooltip: {
        trigger: 'item',
        backgroundColor: colors.tooltipBg,
        borderColor: colors.border,
        textStyle: { color: colors.textPrimary },
        formatter: (params: any) => {
          if (params.dataType === 'edge') {
            const source = labels.get(params.data.source) || params.data.source
            const target = labels.get(params.data.target) || params.data.target
            return `${source} → ${target}: ${formatNumber(params.data.value)} визитов`
          }
          return labels.get(params.name) || params.name
        }
      },
      series: [
        {
          type: 'sankey',
          data,
          links: links.map(link => ({
            source: link.from,
            target: link.to,
            value: link.sessions
          })),
          nodeWidth: 14,
          nodeGap: 12,
          layoutIterations: 32,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.35 },
          label: {
            color: colors.textSecondary,
            fontSize: 11,
            formatter: (params: any) => shortLabel(String(params.name))
          }
        }
      ]
    }

    chart.setOption(option, true)
    chart.resize()
    observeResize(chartEl.value)
    chartError.value = false
  } catch (e) {
    // Sankey кидает исключение на цикле/битых данных — не роняем watcher и вкладку
    chartError.value = true
    try {
      chart?.clear()
    } catch {
      // график мог не инициализироваться — показываем только уведомление
    }
    console.error('[BehaviorFlow] Не удалось построить схему путей:', e)
  }
}

watch(() => props.flow, async () => {
  await nextTick()
  renderChart()
})

onMounted(async () => {
  await nextTick()
  renderChart()
})

onBeforeUnmount(() => {
  disposeChart()
})
</script>

<style lang="scss" scoped>
.flow {
  display: flex;
  flex-direction: column;
  gap: 14px;

  &__card {
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    overflow: hidden;
  }

  &__head {
    padding: 10px 14px;
    border-bottom: 1px solid var(--crm-border);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__title {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__sub,
  &__caption {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__caption { padding: 6px 14px 10px; }

  &__notice { margin: 10px 12px 0; }

  &__chart {
    width: 100%;
    height: 360px;
    padding: 8px 6px 4px;
  }

  &__empty {
    padding: 22px 14px;
    text-align: center;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }

  &__table-wrap { overflow-x: auto; }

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
    .path { font-family: var(--crm-font-mono); font-size: var(--crm-text-xs); }
  }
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
</style>
