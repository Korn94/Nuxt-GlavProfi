// app/components/ui/Snowfall/config.ts
/**
 * ❄️ ВРЕМЕННЫЙ сезонный декор: снег на сайте.
 *
 * ⚠️ Всё, что относится к эффекту, собрано в папке `app/components/ui/Snowfall`
 * (config.ts + useSnowfall.ts + index.vue). Чтобы полностью убрать снег:
 *   1) удалить `<UiSnowfall />` из app/layouts/default.vue и app/layouts/cabinet.vue;
 *   2) удалить папку app/components/ui/Snowfall.
 * Других файлов эффект не касается.
 *
 * Быстрое отключение без удаления кода: поставить `SNOW_ENABLED = false`.
 * Параметры для проверки: `?snow=off` — выключить, `?snow=on` — включить
 * принудительно (даже при reduced-motion), `?snow=low` — экономный режим.
 */

/** Главный выключатель эффекта. */
export const SNOW_ENABLED = true;

/**
 * Слой canvas.
 * 90 — выше контента, но ниже шапок (100), сайдбара кабинета (120),
 * модалок (1000+) и уведомлений (9999).
 */
export const SNOW_Z_INDEX = 90;

/**
 * Блоки, на верхнюю кромку которых ложится снег («полки»).
 *
 * `[class*="card"]` — не селектор полок, а лишь подсказка: из него берутся
 * только элементы, у которых есть класс-токен, заканчивающийся на `card`
 * (`summary-card`, `stat-card`, `task-card`, `premises-preview__card`) —
 * внутренности карточек (`card-body`, `card__title`) отсекаются в коде.
 *
 * Точечно добавить блок: `data-snow-shelf` на элементе.
 * Исключить блок/поддерево: `data-snow-off`.
 */
export const SNOW_SHELF_SELECTOR = [
  'main > *',
  'main section',
  'section',
  '.page-section',
  '[class$="-page"]',
  '[class$="-block"]',
  '[class$="__block"]',
  '.hero__badge',
  '.hero__stats',
  '.footer-container',
].join(', ');

/** Дополнительная выборка «карточных» классов (фильтруется в коде). */
export const SNOW_CARD_HINT_SELECTOR = '[class*="card"]';

/** Опт-ин: элемент считается полкой, даже если не попал в селекторы выше. */
export const SNOW_SHELF_ATTR = 'data-snow-shelf';

/** Опт-аут: поддерево элемента полностью исключается из эффекта. */
export const SNOW_OFF_ATTR = 'data-snow-off';

/** Настройки производительности и внешнего вида. */
export const SNOW_CONFIG = {
  /** Сколько снежинок минимум/максимум (адаптивно по площади экрана). */
  minFlakes: 14,
  maxFlakes: 78,
  /** Площадь экрана (px²) на одну снежинку. */
  areaPerFlake: 24000,
  /** Потолок числа измеренных «полок» на страницу (тяжёлые прайсы). */
  maxShelves: 400,
  /** Сегментов сугроба на одну полку. */
  maxSegmentsPerShelf: 18,
  /** Максимальная высота сугроба на кромке, px. */
  maxShelfHeight: 5,
  /** Прирост высоты сегмента за «прилипшую» снежинку. */
  pileGrowth: 0.2,
  /** Одновременных частиц-обломков после смахивания. */
  maxDebris: 120,
  /**
   * Вероятность, что снежинка останется на кромке блока. Не 1.0 специально:
   * иначе первая же полка в кадре «съедала» бы весь снег и ниже неё падающих
   * снежинок почти не оставалось.
   */
  stickChance: 0.42,
  /** Радиус смахивания курсором, px. */
  sweepRadius: 24,
  /** Радиусы спрайтов снежинок (CSS px, включая мягкий край). */
  spriteRadii: [1.4, 2.1, 3],
} as const;

/** Публичные опции подключения (пробрасываются из `<UiSnowfall />`). */
export interface SnowfallOptions {
  /** Переопределить количество снежинок (по умолчанию — адаптивно). */
  flakes?: number
  /** Переопределить селектор блоков, на которые ложится снег. */
  shelfSelector?: string
  /** Полностью выключить эффект. */
  disabled?: boolean
}

/** Сети, на которых снег не включаем совсем (как у hero-видео). */
const SLOW_CONNECTIONS = ['slow-2g', '2g', '3g']

/**
 * Дешёвая проверка перед загрузкой движка снега (и повторно — в самом движке).
 *
 * Важно: вызывается после `window.load` + `requestIdleCallback`, поэтому
 * основной контент к этому моменту уже загружен и отрисован.
 */
export function canRunSnow(options: SnowfallOptions = {}): boolean {
  if (!SNOW_ENABLED || options.disabled) return false
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false

  // Ручные флаги для проверки: ?snow=off / ?snow=on / ?snow=low
  let forcedOn = false
  try {
    const flag = new URLSearchParams(window.location.search).get('snow')
    if (flag === 'off' || flag === '0' || flag === 'false') return false
    forcedOn = flag === 'on' || flag === '1' || flag === 'true'
  } catch {
    /* пусть декор никогда не ломает страницу */
  }

  if (forcedOn) return true

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false

  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
    deviceMemory?: number
  }
  const connection = nav.connection

  if (connection?.saveData) return false
  if (connection?.effectiveType && SLOW_CONNECTIONS.includes(connection.effectiveType)) return false

  // Совсем слабое железо — не тратим кадры на декор.
  if ((navigator.hardwareConcurrency || 8) <= 2) return false
  if ((nav.deviceMemory || 8) <= 1) return false

  return true
}

