// app/components/ui/Snowfall/useSnowfall.ts
/**
 * ❄️ Лёгкая обвязка снега: Vue-жизненный цикл + отложенная загрузка движка.
 *
 * ⚡ Про скорость загрузки сайта:
 *  - в стартовом JS лежат только этот файл и config.ts (пара килобайт) плюс
 *    пустой `<canvas>`; физика снега — в отдельном чанке `snowEngine.ts`;
 *  - чанк скачивается и запускается ТОЛЬКО после `window.load` +
 *    `requestIdleCallback` — когда основной контент уже загружен и отрисован;
 *  - при reduced-motion / saveData / 2G–3G / слабом устройстве / `?snow=off`
 *    чанк движка не скачивается вообще.
 *
 * ⚠️ Временный сезонный декор. Удаление — см. комментарий в `config.ts`.
 */
import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { SNOW_ENABLED, canRunSnow, type SnowfallOptions } from './config'
// Только тип: динамический импорт ниже не даёт этому файлу утащить движок
// в стартовый чанк (import type стирается при сборке).
import type { SnowEngine } from './snowEngine'

export function useSnowfall(
  canvasRef: Ref<HTMLCanvasElement | null>,
  options: SnowfallOptions = {}
) {
  const route = useRoute()

  let engine: SnowEngine | null = null
  let disposed = false
  let idleHandle: number | null = null
  let startTimer: ReturnType<typeof setTimeout> | null = null
  let loadHandler: (() => void) | null = null

  /** Скачивает и запускает движок — уже после загрузки страницы. */
  async function boot(): Promise<void> {
    if (disposed || engine) return
    if (!SNOW_ENABLED || options.disabled) return
    if (!canRunSnow(options)) return

    const canvas = canvasRef.value
    if (!canvas) return

    try {
      const { createSnowEngine } = await import('./snowEngine')
      if (disposed) return

      engine = createSnowEngine(canvas, options)
      engine.start()
    } catch {
      // Декоративный эффект не должен ломать страницу ни при каких условиях.
      engine = null
    }
  }

  /** Ждём полной загрузки страницы (картинки/шрифты/гидратация), затем простой. */
  function scheduleBoot(): void {
    if (document.readyState === 'complete') {
      runWhenIdle()
      return
    }

    loadHandler = () => {
      loadHandler = null
      runWhenIdle()
    }
    window.addEventListener('load', loadHandler, { once: true })
  }

  function runWhenIdle(): void {
    const requestIdle = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      }
    ).requestIdleCallback

    if (typeof requestIdle === 'function') {
      idleHandle = requestIdle(
        () => {
          idleHandle = null
          void boot()
        },
        { timeout: 3000 }
      )
    } else {
      startTimer = setTimeout(() => {
        startTimer = null
        void boot()
      }, 900)
    }
  }

  watch(
    () => route.fullPath,
    () => {
      // Страница сменилась — у новых блоков другие кромки.
      engine?.rebuild()
    }
  )

  onMounted(() => {
    if (!SNOW_ENABLED || options.disabled) return
    scheduleBoot()
  })

  onBeforeUnmount(() => {
    disposed = true

    engine?.destroy()
    engine = null

    if (startTimer) {
      clearTimeout(startTimer)
      startTimer = null
    }

    const cancelIdle = (
      window as Window & { cancelIdleCallback?: (handle: number) => void }
    ).cancelIdleCallback
    if (idleHandle !== null && typeof cancelIdle === 'function') {
      cancelIdle(idleHandle)
      idleHandle = null
    }

    if (loadHandler) {
      window.removeEventListener('load', loadHandler)
      loadHandler = null
    }
  })
}
