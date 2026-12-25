// app/components/pages/Cabinet/Operation/composables/useLoadSentinel.ts
/**
 * «Дозагрузка по достижению конца» для скроллящегося списка операций.
 *
 * Как работает:
 *  - в конце списка стоит невидимый маркер (sentinel);
 *  - IntersectionObserver следит за ним внутри скроллящегося контейнера списка
 *    (`root`) с запасом `rootMargin` — дозагрузка стартует чуть раньше,
 *    чем пользователь докрутит до самого низа;
 *  - колонка пересоздаётся через `v-if` (скелетон / пусто / ошибка), поэтому
 *    observer переподключается к новым DOM-элементам;
 *  - после дозагрузки список может остаться короче контейнера: маркер не выходил
 *    из зоны видимости и observer повторно не сработает — поэтому после каждого
 *    обновления списка видимость маркера проверяется вручную.
 *
 * @example
 *   const { supported } = useLoadSentinel({
 *     rootRef: listRef,
 *     sentinelRef: sentinelRef,
 *     canLoad: () => hasMore.value && !loadingMore.value,
 *     onLoad: () => loadMore(),
 *     watchSource: () => [items.value.length, loadingMore.value]
 *   })
 */
import { watch, onMounted, onBeforeUnmount, nextTick, type Ref } from 'vue'

export type LoadSentinelOptions = {
  /** Скроллящийся контейнер списка (root для IntersectionObserver) */
  rootRef: Ref<HTMLElement | null>
  /** Маркер в конце списка: попал в зону видимости — грузим ещё */
  sentinelRef: Ref<HTMLElement | null>
  /** Можно ли сейчас грузить (есть ещё данные, нет запроса в полёте и ошибки) */
  canLoad: () => boolean
  /** Запуск дозагрузки */
  onLoad: () => void
  /** Источник для перепроверки маркера после обновления списка */
  watchSource: () => unknown
  /** Запас в пикселях до края списка (по умолчанию 200) */
  rootMargin?: number
}

export function useLoadSentinel(options: LoadSentinelOptions) {
  const margin = options.rootMargin ?? 200
  /** Есть ли IntersectionObserver (если нет — UI покажет кнопку «Загрузить ещё») */
  const supported = typeof IntersectionObserver !== 'undefined'

  let observer: IntersectionObserver | null = null
  let observedRoot: HTMLElement | null = null
  let observedSentinel: HTMLElement | null = null

  function trigger() {
    if (!options.canLoad()) return
    options.onLoad()
  }

  function disconnect() {
    observer?.disconnect()
    observer = null
    observedRoot = null
    observedSentinel = null
  }

  /** (Пере)подключение observer к актуальным DOM-элементам списка */
  function connect() {
    const root = options.rootRef.value
    const sentinel = options.sentinelRef.value
    if (!supported || !root || !sentinel) return
    // Элементы те же — observer уже настроен
    if (observer && observedRoot === root && observedSentinel === sentinel) return

    disconnect()
    observedRoot = root
    observedSentinel = sentinel
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(entry => entry.isIntersecting)) trigger()
      },
      { root, rootMargin: `0px 0px ${margin}px 0px`, threshold: 0 }
    )
    observer.observe(sentinel)
  }

  /**
   * Ручная проверка видимости маркера.
   * Нужна, когда после дозагрузки список всё ещё короче контейнера:
   * маркер не выходил из зоны видимости, и observer повторно не сработает.
   */
  function checkVisible() {
    const root = options.rootRef.value
    const sentinel = options.sentinelRef.value
    if (!root || !sentinel) return

    const rootRect = root.getBoundingClientRect()
    const sentinelRect = sentinel.getBoundingClientRect()
    // Маркер ниже видимой части контейнера — ещё рано
    if (sentinelRect.top > rootRect.bottom + margin) return
    // Маркер выше контейнера (список прокручен вниз) — грузить не надо
    if (sentinelRect.bottom < rootRect.top) return

    trigger()
  }

  onMounted(connect)

  // Колонка пересоздаётся v-if (скелетон / пусто / ошибка) — переподключаемся
  watch([options.rootRef, options.sentinelRef], () => {
    disconnect()
    connect()
  }, { flush: 'post' })

  // Список обновился (дозагрузка, сброс) — проверяем, не пора ли грузить ещё
  watch(options.watchSource, async () => {
    await nextTick()
    connect()
    checkVisible()
  }, { flush: 'post' })

  onBeforeUnmount(disconnect)

  return { supported }
}
