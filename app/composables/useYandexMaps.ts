/**
 * app/composables/useYandexMaps.ts
 *
 * Единая загрузка JavaScript API Яндекс.Карт (2.1).
 *
 * Зачем композабл:
 * - на сайте две карты (портфолио `/projects` и офис `/contacts`), скрипт API
 *   должен грузиться один раз, а не по разу на каждый компонент;
 * - ключ живёт в `runtimeConfig.public.yandexMapsApiKey` (переопределяется
 *   через `NUXT_PUBLIC_YANDEX_MAPS_API_KEY`), а не хардкодом в компонентах;
 * - раньше `YandexMap.vue` чистил теги `api-maps.yandex.ru/v3`, но грузил `2.1`,
 *   поэтому при повторной инициализации мог появиться дубль скрипта.
 *
 * ⚠️ Про рекламу: баннеры показывает Виджет/Конструктор Яндекс Карт.
 * Карты на JS API 2.1 рекламный загрузчик (`yandex.ru/ads/system/context.js`)
 * не подключают, поэтому на `/projects` и `/contacts` рекламы нет.
 * Прятать рекламу из сторонних виджетов через CSS/JS нельзя — это нарушение
 * п. 2.2.4 Условий использования и п. 4.3.6 Оферты Яндекса.
 */

type Ymaps = any

/** Селектор уже добавленного на страницу скрипта API (2.1 и любые соседние версии). */
const SCRIPT_SELECTOR = 'script[src*="api-maps.yandex.ru"]'

/** Промис загрузки — общий на всё приложение, чтобы не грузить скрипт дважды. */
let loadPromise: Promise<Ymaps> | null = null

export const useYandexMaps = () => {
  const config = useRuntimeConfig()
  const apiKey = String(config.public.yandexMapsApiKey || '')

  /**
   * Загружает (или возвращает уже загруженный) API Яндекс.Карт.
   * Клиент-only: вызывать из `onMounted`/обработчиков, не в SSR.
   */
  const load = (): Promise<Ymaps> => {
    if (typeof window === 'undefined') {
      return Promise.reject(new Error('Yandex Maps API доступен только в браузере'))
    }

    const existing = (window as any).ymaps
    if (existing?.Map) {
      return Promise.resolve(existing)
    }

    if (loadPromise) return loadPromise

    if (!apiKey) {
      return Promise.reject(new Error('Не задан ключ Яндекс.Карт: NUXT_PUBLIC_YANDEX_MAPS_API_KEY'))
    }

    loadPromise = new Promise<Ymaps>((resolve, reject) => {
      // Убираем остатки прошлых подключений (в т.ч. ошибочный селектор v3 из старого кода).
      document.querySelectorAll(SCRIPT_SELECTOR).forEach(script => script.remove())

      const script = document.createElement('script')
      script.src = `https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(apiKey)}&lang=ru_RU`
      script.async = true
      script.dataset.yandexMapsApi = '2.1'

      script.onload = () => {
        if (!(window as any).ymaps) {
          loadPromise = null
          reject(new Error('ymaps не определён после загрузки скрипта'))
          return
        }
        (window as any).ymaps.ready(() => resolve((window as any).ymaps))
      }

      script.onerror = () => {
        loadPromise = null
        reject(new Error('Ошибка загрузки Yandex Maps API'))
      }

      document.head.appendChild(script)
    })

    return loadPromise
  }

  return { load, apiKey }
}
