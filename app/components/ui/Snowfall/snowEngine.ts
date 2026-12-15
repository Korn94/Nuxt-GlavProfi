// app/components/ui/Snowfall/snowEngine.ts
/**
 * ❄️ Тяжёлая часть эффекта: физика, «полки», накопление и смахивание.
 *
 * ⚠️ В стартовый чанк этот файл НЕ попадает: его динамически импортирует
 * `useSnowfall.ts` только после `window.load` + `requestIdleCallback`, т.е.
 * когда основной контент уже загружен и отрисован.
 *
 * Здесь нет Vue-хуков — движок живёт на чистом DOM/canvas: так его можно
 * грузить отдельным чанком и не раздувать JS первой загрузки.
 *
 * Почему так, а не CSS-снежинками/DOM-сугробами:
 *  - один `<canvas>` и один `requestAnimationFrame` на всё приложение — нет
 *    reflow/paint от десятков DOM-элементов;
 *  - снежинки — предрендеренные спрайты и `drawImage`, а не `arc()` на каждую;
 *  - DPR ограничен 1.25, на «экономных» устройствах кадры считаются ~30 раз/с;
 *  - «полки» (верхние кромки блоков) измеряются только по событиям (старт,
 *    смена маршрута, resize, шрифты, ResizeObserver), а не в каждом кадре;
 *  - видимость полок отслеживает IntersectionObserver.
 */
import {
  SNOW_CARD_HINT_SELECTOR,
  SNOW_CONFIG,
  SNOW_OFF_ATTR,
  SNOW_SHELF_ATTR,
  SNOW_SHELF_SELECTOR,
  canRunSnow,
  type SnowfallOptions
} from './config'

export interface SnowEngine {
  /** Инициализация canvas и запуск цикла анимации. */
  start(): void
  /** Пересобрать кромки блоков (после смены страницы/раскрытия контента). */
  rebuild(): void
  /** Полная остановка: цикл, наблюдатели, слушатели. */
  destroy(): void
}

interface Snowflake {
  x: number
  y: number
  size: number
  sprite: number
  vy: number
  swayAmp: number
  swaySpeed: number
  phase: number
  alpha: number
}

interface SnowSegment {
  /** Левый край в координатах документа. */
  x: number
  /** Ширина сегмента, px. */
  w: number
  /** Высота сугроба, px. */
  h: number
}

interface Shelf {
  el: Element
  /** Верхняя кромка в координатах документа. */
  top: number
  left: number
  width: number
  segs: SnowSegment[]
  visible: boolean
  /** Экранные координаты, пересчитываются в кадре (без чтения DOM). */
  screenTop: number
  screenLeft: number
}

interface Debris {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  maxLife: number
}

/** Класс-токен карточки: `card`, `summary-card`, `premises-preview__card`. */
const CARD_TOKEN_RE = /(?:^|[-_])card$/

/** Элементы, поверх которых снег не кладём (навигация, модалки, сайдбары). */
const IGNORE_ANCESTORS = 'header, aside, nav, [role="dialog"], [role="menu"], .modal'

/**
 * Создаёт движок снега для готового canvas.
 * Вызывается только на клиенте и только после загрузки основного контента
 * (см. `useSnowfall.ts`).
 */
export function createSnowEngine(
  canvasEl: HTMLCanvasElement,
  options: SnowfallOptions = {}
): SnowEngine {
  let canvas: HTMLCanvasElement | null = canvasEl
  let ctx: CanvasRenderingContext2D | null = null

  let ratio = 1
  let viewW = 0
  let viewH = 0

  let started = false
  let rafId: number | null = null
  let lastFrame = 0
  let frameInterval = 1000 / 60
  let totalTime = 0
  let forceLow = false

  let flakes: Snowflake[] = []
  let debris: Debris[] = []
  let sprites: HTMLCanvasElement[] = []
  let spriteSizes: number[] = []

  const shelves: Shelf[] = []
  const visibleShelves: Shelf[] = []
  const shelfByEl = new Map<Element, Shelf>()
  let shelfObserver: IntersectionObserver | null = null

  const pointer = { x: -9999, y: -9999, dx: 0, dy: 0, lastMove: 0, hasMoved: false }

  let rebuildTimer: ReturnType<typeof setTimeout> | null = null
  let resizeTimer: ReturnType<typeof setTimeout> | null = null
  let resizeObserver: ResizeObserver | null = null
  let motionQuery: MediaQueryList | null = null
  // ============================================================
  // УСЛОВИЯ ЗАПУСКА И КАЧЕСТВО
  // ============================================================

  /** Экономный режим: меньше снежинок и ~30 fps. */
  function detectLowPower(): boolean {
    if (forceLow) return true

    const nav = navigator as Navigator & { deviceMemory?: number }
    return (
      window.matchMedia?.('(pointer: coarse)').matches === true ||
      (navigator.hardwareConcurrency || 8) <= 4 ||
      (nav.deviceMemory || 8) <= 4
    )
  }

  /** Считает fps/количество снежинок и запоминает режим качества. */
  function applyQuality(): number {
    const lowPower = detectLowPower()
    frameInterval = lowPower ? 1000 / 30 : 1000 / 60

    if (typeof options.flakes === 'number') {
      return Math.max(1, Math.min(SNOW_CONFIG.maxFlakes, Math.round(options.flakes)))
    }

    const density = (viewW * viewH) / SNOW_CONFIG.areaPerFlake
    const factor = lowPower ? 0.6 : 1
    const min = lowPower ? 10 : SNOW_CONFIG.minFlakes
    return Math.round(Math.min(SNOW_CONFIG.maxFlakes, Math.max(min, density * factor)))
  }

  // ============================================================
  // CANVAS, СПРАЙТЫ, СНЕЖИНКИ
  // ============================================================

  function createSprite(radius: number): HTMLCanvasElement {
    const sizeCss = radius * 2
    const sizePx = Math.max(2, Math.ceil(sizeCss * ratio))
    const sprite = document.createElement('canvas')
    sprite.width = sizePx
    sprite.height = sizePx

    const g = sprite.getContext('2d')
    if (!g) return sprite

    g.scale(sizePx / sizeCss, sizePx / sizeCss)
    const center = sizeCss / 2
    // Белое ядро + холодный мягкий ореол: снег читается и на тёмных, и на
    // белых секциях (на белом остаётся лёгкая голубоватая тень).
    const gradient = g.createRadialGradient(center, center, 0, center, center, center)
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
    gradient.addColorStop(0.45, 'rgba(244, 250, 255, 0.78)')
    gradient.addColorStop(0.72, 'rgba(184, 210, 232, 0.4)')
    gradient.addColorStop(1, 'rgba(184, 210, 232, 0)')

    g.fillStyle = gradient
    g.beginPath()
    g.arc(center, center, center - 0.35, 0, Math.PI * 2)
    g.fill()

    return sprite
  }

  function resizeCanvas(): void {
    if (!canvas) return

    ratio = Math.min(window.devicePixelRatio || 1, 1.25)
    viewW = Math.max(1, window.innerWidth)
    viewH = Math.max(1, window.innerHeight)

    canvas.width = Math.max(1, Math.round(viewW * ratio))
    canvas.height = Math.max(1, Math.round(viewH * ratio))

    if (ctx) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, viewW, viewH)
    }

    sprites = SNOW_CONFIG.spriteRadii.map((radius) => createSprite(radius))
    spriteSizes = SNOW_CONFIG.spriteRadii.map((radius) => radius * 2)

    for (const flake of flakes) {
      if (flake.x > viewW) flake.x = Math.random() * viewW
      if (flake.y > viewH) flake.y = Math.random() * viewH
    }
  }

  function pickSpriteIndex(): number {
    const roll = Math.random()
    if (roll < 0.55) return 0
    if (roll < 0.85) return 1
    return 2
  }

  function createFlake(spread: boolean): Snowflake {
    const sprite = pickSpriteIndex()
    return {
      x: Math.random() * viewW,
      // Новые снежинки появляются над экраном, стартовые — сразу по всей высоте.
      y: spread ? Math.random() * viewH : -8 - Math.random() * viewH * 0.5,
      size: spriteSizes[sprite] ?? 3,
      sprite,
      vy: 16 + Math.random() * 42,
      swayAmp: 5 + Math.random() * 16,
      swaySpeed: 0.35 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.4 + Math.random() * 0.55
    }
  }

  function respawnFlake(flake: Snowflake): void {
    Object.assign(flake, createFlake(false))
  }
  // ============================================================
  // «ПОЛКИ»: ВЕРХНИЕ КРОМКИ БЛОКОВ
  // ============================================================

  function hasCardClass(el: Element): boolean {
    const list = el.classList
    for (let i = 0; i < list.length; i++) {
      const token = list.item(i)
      if (token && CARD_TOKEN_RE.test(token)) return true
    }
    return false
  }

  /**
   * Пересобирает полки. Вызывается только по событиям (не в кадре):
   * старт, смена маршрута, resize, готовность шрифтов, ResizeObserver.
   */
  function collectShelves(): void {
    if (!started) return

    if (shelfObserver) {
      shelfObserver.disconnect()
      shelfObserver = null
    }
    shelfByEl.clear()
    shelves.length = 0
    visibleShelves.length = 0

    const baseSelector = options.shelfSelector || SNOW_SHELF_SELECTOR
    const nodes = document.querySelectorAll<HTMLElement>(
      `${baseSelector}, ${SNOW_CARD_HINT_SELECTOR}, [${SNOW_SHELF_ATTR}]`
    )

    const scrollX = window.scrollX || 0
    const scrollY = window.scrollY || 0
    const viewportWidth = document.documentElement.clientWidth || viewW
    const seen: Record<string, true> = Object.create(null)

    for (const el of Array.from(nodes)) {
      if (shelves.length >= SNOW_CONFIG.maxShelves) break
      if (el === canvas) continue

      // Ручной опт-аут (на самом элементе или на поддереве).
      if (el.hasAttribute(SNOW_OFF_ATTR) || el.closest(`[${SNOW_OFF_ATTR}]`)) continue
      // Ничего не кладём на навигацию, сайдбары и модалки.
      if (el.closest(IGNORE_ANCESTORS)) continue

      const explicit = el.hasAttribute(SNOW_SHELF_ATTR)
      if (!explicit && !el.matches(baseSelector) && !hasCardClass(el)) continue

      const rect = el.getBoundingClientRect()
      if (rect.width < 80 || rect.height < 28) continue
      if (!Number.isFinite(rect.top) || !Number.isFinite(rect.left)) continue

      // Фиксированные/sticky элементы «уезжают» относительно документа —
      // снег на них выглядел бы оторванным. Стоимость getComputedStyle здесь
      // допустима: сбор идёт только по событиям.
      const position = window.getComputedStyle(el).position
      if (position === 'fixed' || position === 'sticky') continue

      const top = Math.round((rect.top + scrollY) * 2) / 2
      const left = Math.max(0, Math.round((rect.left + scrollX) * 2) / 2)
      const right = Math.min(viewportWidth, Math.round((rect.right + scrollX) * 2) / 2)
      const width = right - left
      if (width < 60) continue

      // Вложенные обёртки с той же кромкой (BlockAnimator + section) не дублируем.
      const key = `${Math.round(top)}|${Math.round(left)}|${Math.round(width)}`
      if (seen[key]) continue
      seen[key] = true

      const shelf: Shelf = {
        el,
        top,
        left,
        width,
        segs: [],
        visible: false,
        screenTop: 0,
        screenLeft: 0
      }
      shelves.push(shelf)
      shelfByEl.set(el, shelf)
    }

    if (!shelves.length) return

    if (typeof IntersectionObserver === 'undefined') {
      for (const shelf of shelves) shelf.visible = true
      return
    }

    shelfObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const shelf = shelfByEl.get(entry.target)
          if (shelf) shelf.visible = entry.isIntersecting
        }
      },
      { rootMargin: '260px 0px 260px 0px', threshold: 0 }
    )

    for (const shelf of shelves) shelfObserver.observe(shelf.el)
  }

  /** Снежинка прилипла к кромке: сгусток растёт/сливается с соседним. */
  function addToShelf(shelf: Shelf, docX: number, flakeRadius: number): void {
    const width = Math.max(2, flakeRadius * 2 + 1)
    const left = Math.max(
      shelf.left,
      Math.min(docX - width / 2, shelf.left + shelf.width - 2)
    )
    const height = Math.min(SNOW_CONFIG.maxShelfHeight, 1.2 + flakeRadius * 0.6)

    for (const seg of shelf.segs) {
      if (left + width >= seg.x - 5 && left <= seg.x + seg.w + 5) {
        const newLeft = Math.min(seg.x, left)
        const newRight = Math.max(seg.x + seg.w, left + width)
        seg.x = newLeft
        seg.w = Math.min(shelf.left + shelf.width, newRight) - newLeft
        seg.h = Math.min(SNOW_CONFIG.maxShelfHeight, Math.max(seg.h, height) + SNOW_CONFIG.pileGrowth)
        return
      }
    }

    if (shelf.segs.length >= SNOW_CONFIG.maxSegmentsPerShelf) return
    shelf.segs.push({ x: left, w: width, h: height })
    shelf.segs.sort((a, b) => a.x - b.x)
  }
  /** Сбивает снег в радиусе курсора и выбрасывает «обломки». */
  function sweep(clientX: number, clientY: number, scrollX: number, scrollY: number): void {
    const docX = clientX + scrollX
    const docY = clientY + scrollY
    const radius = SNOW_CONFIG.sweepRadius
    const speed = Math.min(1.8, 0.5 + (Math.abs(pointer.dx) + Math.abs(pointer.dy)) / 30)

    for (const shelf of visibleShelves) {
      if (!shelf.segs.length) continue
      if (docY < shelf.top - 16 || docY > shelf.top + 14) continue

      for (let i = shelf.segs.length - 1; i >= 0; i--) {
        const seg = shelf.segs[i]
        if (!seg) continue
        const segRight = seg.x + seg.w
        if (segRight < docX - radius || seg.x > docX + radius) continue

        const cutLeft = Math.max(seg.x, docX - radius)
        const cutRight = Math.min(segRight, docX + radius)
        const cutWidth = cutRight - cutLeft
        if (cutWidth <= 0.5) continue

        shelf.segs.splice(i, 1)
        if (cutLeft - seg.x > 1) shelf.segs.push({ x: seg.x, w: cutLeft - seg.x, h: seg.h })
        if (segRight - cutRight > 1) {
          shelf.segs.push({ x: cutRight, w: segRight - cutRight, h: seg.h })
        }

        spawnDebris(cutLeft - scrollX, shelf.screenTop, cutWidth, speed)
      }
    }
  }

  function spawnDebris(x: number, y: number, width: number, strength: number): void {
    const count = Math.min(5, 1 + Math.floor(width / 9))

    for (let i = 0; i < count; i++) {
      if (debris.length >= SNOW_CONFIG.maxDebris) return
      const vx = pointer.dx * 0.5 * strength + (Math.random() - 0.5) * 70
      debris.push({
        x: x + Math.random() * Math.max(1, width),
        y: y - Math.random() * 2,
        vx: Math.max(-380, Math.min(380, vx)),
        vy: -30 - Math.random() * 60,
        size: 2 + Math.random() * 2.4,
        life: 0.55 + Math.random() * 0.5,
        maxLife: 1.05
      })
    }
  }
  // ============================================================
  // КАДР: ФИЗИКА И ОТРИСОВКА
  // ============================================================

  function update(dt: number, now: number): void {
    const scrollX = window.scrollX || 0
    const scrollY = window.scrollY || 0
    const wind = Math.sin(totalTime / 4.5) * 7

    // Актуальные полки: только видимые и попавшие в кадр (± запас).
    visibleShelves.length = 0
    for (const shelf of shelves) {
      if (!shelf.visible) continue
      const screenTop = shelf.top - scrollY
      if (screenTop < -32 || screenTop > viewH + 32) continue
      shelf.screenTop = screenTop
      shelf.screenLeft = shelf.left - scrollX
      visibleShelves.push(shelf)
    }

    // Курсор «работает» только пока пользователь реально двигает мышь/палец.
    const pointerActive = pointer.hasMoved && now - pointer.lastMove < 160
    if (pointerActive && Math.abs(pointer.dx) + Math.abs(pointer.dy) > 2) {
      sweep(pointer.x, pointer.y, scrollX, scrollY)
    }

    totalTime += dt

    for (const flake of flakes) {
      if (pointerActive) {
        const dx = flake.x - pointer.x
        const dy = flake.y - pointer.y
        const dist2 = dx * dx + dy * dy
        const radius = 90
        if (dist2 < radius * radius) {
          const dist = Math.sqrt(dist2) || 1
          const strength = 1 - dist / radius
          flake.x += (dx / dist) * strength * 90 * dt + pointer.dx * strength * 0.5
          flake.y += (dy / dist) * strength * 30 * dt
        }
      }

      const prevY = flake.y
      flake.phase += flake.swaySpeed * dt
      flake.x += (Math.sin(flake.phase) * flake.swayAmp + wind) * dt
      flake.y += flake.vy * dt

      if (flake.x < -20) flake.x = viewW + 20
      else if (flake.x > viewW + 20) flake.x = -20

      if (flake.y > viewH + 16) {
        respawnFlake(flake)
        continue
      }

      if (flake.vy <= 0) continue

      // Пересечение верхней кромки полки — снежинка остаётся на блоке.
      for (const shelf of visibleShelves) {
        const screenTop = shelf.screenTop
        if (screenTop < 4) continue
        if (prevY <= screenTop && flake.y >= screenTop) {
          if (
            flake.x >= shelf.screenLeft &&
            flake.x <= shelf.screenLeft + shelf.width &&
            Math.random() < SNOW_CONFIG.stickChance
          ) {
            addToShelf(shelf, flake.x + scrollX, flake.size / 2)
            respawnFlake(flake)
            break
          }
        }
      }
    }

    for (let i = debris.length - 1; i >= 0; i--) {
      const piece = debris[i]
      if (!piece) continue
      piece.x += piece.vx * dt
      piece.y += piece.vy * dt
      piece.vy += 320 * dt
      piece.life -= dt
      if (piece.life <= 0 || piece.y > viewH + 40 || piece.x < -40 || piece.x > viewW + 40) {
        debris.splice(i, 1)
      }
    }
  }

  function drawPiles(scrollX: number): void {
    if (!ctx) return

    ctx.fillStyle = 'rgba(250, 253, 255, 0.95)'
    ctx.strokeStyle = 'rgba(150, 180, 205, 0.55)'
    ctx.lineWidth = 0.8

    for (const shelf of visibleShelves) {
      if (!shelf.segs.length) continue
      const screenTop = shelf.screenTop

      for (const seg of shelf.segs) {
        const x = seg.x - scrollX
        if (x > viewW + 6 || x + seg.w < -6) continue

        const w = Math.max(1, seg.w)
        const h = Math.min(SNOW_CONFIG.maxShelfHeight, Math.max(1, seg.h))
        const top = screenTop - h
        const cut = Math.min(h, w / 2)

        // Сугроб: скруглённые верхние углы, плоское основание на кромке.
        ctx.beginPath()
        ctx.moveTo(x, screenTop)
        ctx.lineTo(x, top + cut)
        ctx.quadraticCurveTo(x, top, x + cut, top)
        ctx.lineTo(x + w - cut, top)
        ctx.quadraticCurveTo(x + w, top, x + w, top + cut)
        ctx.lineTo(x + w, screenTop)
        ctx.closePath()
        ctx.fill()

        // Тень-кромка: снег остаётся заметным и на белых секциях.
        ctx.beginPath()
        ctx.moveTo(x + 0.5, screenTop + 0.4)
        ctx.lineTo(x + w - 0.5, screenTop + 0.4)
        ctx.stroke()
      }
    }
  }

  function draw(): void {
    if (!ctx) return

    const scrollX = window.scrollX || 0
    ctx.clearRect(0, 0, viewW, viewH)
    drawPiles(scrollX)

    for (const flake of flakes) {
      const size = spriteSizes[flake.sprite] ?? flake.size
      if (flake.y < -20 || flake.y > viewH + 20) continue
      const half = size / 2
      ctx.globalAlpha = flake.alpha
      ctx.drawImage(sprites[flake.sprite]!, flake.x - half, flake.y - half, size, size)
    }

    for (const piece of debris) {
      const sprite = sprites[1] ?? sprites[0]
      if (!sprite) continue
      ctx.globalAlpha = Math.max(0, Math.min(1, piece.life / piece.maxLife)) * 0.9
      ctx.drawImage(sprite, piece.x - piece.size / 2, piece.y - piece.size / 2, piece.size, piece.size)
    }

    ctx.globalAlpha = 1
  }
  // ============================================================
  // ЖИЗНЕННЫЙ ЦИКЛ И ЦИКЛ АНИМАЦИИ
  // ============================================================

  function frame(now: number): void {
    if (!started) {
      rafId = null
      return
    }
    rafId = requestAnimationFrame(frame)

    if (!lastFrame) {
      lastFrame = now
      return
    }

    const elapsed = now - lastFrame
    if (elapsed < frameInterval - 1) return

    // Клампим dt: после возврата из фона/сна кадр не должен «телепортировать» снег.
    const dt = Math.min(elapsed / 1000, 0.05)
    lastFrame = now
    update(dt, now)
    draw()
  }

  function startLoop(): void {
    if (rafId !== null) return
    lastFrame = 0
    rafId = requestAnimationFrame(frame)
  }

  function stopLoop(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
  }

  function start(): void {
    if (started || !canRunSnow(options)) return
    if (!canvas) return

    ctx = canvas.getContext('2d', { alpha: true, desynchronized: true })
    if (!ctx) return

    started = true

    try {
      forceLow = new URLSearchParams(window.location.search).get('snow') === 'low'
    } catch {
      forceLow = false
    }

    resizeCanvas()
    buildFlakes(applyQuality())
    collectShelves()
    startLoop()
  }

  function stop(): void {
    if (!started) return
    started = false
    stopLoop()

    if (shelfObserver) {
      shelfObserver.disconnect()
      shelfObserver = null
    }
    shelfByEl.clear()
    shelves.length = 0
    visibleShelves.length = 0
    flakes = []
    debris = []

    if (ctx) ctx.clearRect(0, 0, viewW, viewH)
  }

  function buildFlakes(count: number): void {
    flakes = []
    for (let i = 0; i < count; i++) flakes.push(createFlake(true))
  }

  /** Пересчёт полок из событий — с дебаунсом, чтобы не дёргать layout. */
  function scheduleRebuild(delay: number): void {
    if (!started) return
    if (rebuildTimer) clearTimeout(rebuildTimer)
    rebuildTimer = setTimeout(() => {
      rebuildTimer = null
      if (started) collectShelves()
    }, delay)
  }

  /** Публичный метод: пересобрать полки после смены страницы. */
  function rebuild(): void {
    scheduleRebuild(420)
  }

  function onResize(): void {
    if (!started) return
    if (resizeTimer) clearTimeout(resizeTimer)
    resizeTimer = setTimeout(() => {
      resizeTimer = null
      resizeCanvas()
      scheduleRebuild(150)
    }, 200)
  }

  function onPointerMove(event: PointerEvent): void {
    if (pointer.hasMoved) {
      pointer.dx = Math.max(-90, Math.min(90, event.clientX - pointer.x))
      pointer.dy = Math.max(-90, Math.min(90, event.clientY - pointer.y))
    }
    pointer.x = event.clientX
    pointer.y = event.clientY
    pointer.hasMoved = true
    pointer.lastMove = performance.now()
  }

  function onVisibilityChange(): void {
    if (!started) return
    if (document.hidden) stopLoop()
    else startLoop()
  }

  function onMotionChange(): void {
    if (motionQuery?.matches) stop()
    else if (!started) start()
  }

  // ============================================================
  // СЛУШАТЕЛИ (один раз на жизнь движка) И ОЧИСТКА
  // ============================================================

  function attachListeners(): void {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    motionQuery.addEventListener?.('change', onMotionChange)

    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)

    if (typeof ResizeObserver !== 'undefined' && document.body) {
      // Контент меняется после загрузки картинок/данных/раскрытия блоков —
      // кромки блоков нужно пересчитать. Это событие, а не чтение в кадре.
      resizeObserver = new ResizeObserver(() => scheduleRebuild(500))
      resizeObserver.observe(document.body)
    }

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => scheduleRebuild(300)).catch(() => {})
    }
  }

  function detachListeners(): void {
    motionQuery?.removeEventListener?.('change', onMotionChange)
    window.removeEventListener('resize', onResize)
    window.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }

  function destroy(): void {
    stop()
    detachListeners()

    if (rebuildTimer) {
      clearTimeout(rebuildTimer)
      rebuildTimer = null
    }
    if (resizeTimer) {
      clearTimeout(resizeTimer)
      resizeTimer = null
    }

    resizeObserver?.disconnect()
    resizeObserver = null

    canvas = null
    ctx = null
  }

  attachListeners()

  return { start, rebuild, destroy }
}





