<!-- app/components/ui/Snowfall/index.vue -->
<!--
  ❄️ Снег на сайте — ВРЕМЕННЫЙ сезонный декор (зима).

  Весь эффект изолирован в папке `app/components/ui/Snowfall`:
    config.ts      — выключатель, селекторы блоков, лимиты;
    useSnowfall.ts — физика, накопление на блоках, смахивание курсором;
    index.vue      — этот canvas и подключение.

  Чтобы полностью убрать снег:
    1) удалить `<UiSnowfall />` из app/layouts/default.vue и app/layouts/cabinet.vue;
    2) удалить папку app/components/ui/Snowfall.
  Быстро отключить, не удаляя: SNOW_ENABLED = false в config.ts или `?snow=off`.
-->
<template>
  <canvas
    ref="canvasRef"
    class="snowfall"
    :style="{ zIndex: SNOW_Z_INDEX }"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { SNOW_Z_INDEX } from './config'
import { useSnowfall } from './useSnowfall'

const props = defineProps<{
  /** Выключить эффект (например, на служебной странице). */
  disabled?: boolean
  /** Переопределить число снежинок (по умолчанию — адаптивно). */
  flakes?: number
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)

useSnowfall(canvasRef, { disabled: props.disabled, flakes: props.flakes })
</script>

<style lang="scss" scoped>
.snowfall {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  // Только композитинг: слой не влияет на layout страницы.
  will-change: transform;
}
</style>
