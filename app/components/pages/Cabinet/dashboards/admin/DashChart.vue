<!-- app/components/pages/Cabinet/dashboards/admin/DashChart.vue -->
<!-- Обёртка над ECharts: init / resize / dispose. Цвета осей берутся из CRM-переменных (тёмная и светлая темы). -->
<template>
  <div ref="rootRef" class="dash-chart" :style="{ height: `${height}px` }" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ECharts, EChartsOption } from 'echarts'
import { echarts } from '~/lib/echarts'
import type { DashChartColors } from '~/types/adminDashboard'

const props = withDefaults(defineProps<{
  /** Функция получает цвета текущей темы кабинета и возвращает option графика */
  build: (colors: DashChartColors) => EChartsOption
  height?: number
}>(), { height: 220 })

const rootRef = ref<HTMLElement | null>(null)
let chart: ECharts | null = null
let observer: ResizeObserver | null = null

/** Цвета текста/сетки из CSS-переменных кабинета (canvas не понимает var()) */
function themeColors(): DashChartColors {
  const style = rootRef.value ? getComputedStyle(rootRef.value) : null
  const read = (name: string, fallback: string) => style?.getPropertyValue(name).trim() || fallback
  return {
    text: read('--crm-text-secondary', '#9aa0b8'),
    muted: read('--crm-text-muted', '#7a7f96'),
    grid: read('--crm-border', 'rgba(255,255,255,0.07)'),
    tooltipBg: read('--crm-bg-elevated', '#1a1e28'),
    tooltipText: read('--crm-text-primary', '#e2e4ec')
  }
}

function render() {
  if (!rootRef.value) return
  if (!chart) chart = echarts.init(rootRef.value)
  const c = themeColors()
  const option = props.build(c)

  chart.setOption({
    backgroundColor: 'transparent',
    textStyle: { color: c.text },
    animationDuration: 500,
    ...option,
    tooltip: {
      backgroundColor: c.tooltipBg,
      borderColor: c.grid,
      textStyle: { color: c.tooltipText, fontSize: 12 },
      // Тултип монтируем в body: иначе карточка (overflow: hidden) обрезает его
      // у нижней/верхней границы блока (z-index 9999999 ставит сам ECharts)
      appendToBody: true,
      ...(option.tooltip as object)
    }
  } as EChartsOption, true)
}

onMounted(() => {
  render()
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    observer = new ResizeObserver(() => chart?.resize())
    observer.observe(rootRef.value)
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  chart?.dispose()
  chart = null
})

// build — новая функция при каждом рендере родителя, поэтому следим за ней
watch(() => props.build, render)
</script>


<style lang="scss" scoped>
.dash-chart {
  width: 100%;
  min-width: 0;
}
</style>
