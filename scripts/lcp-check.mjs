// scripts/lcp-check.mjs
/**
 * 📊 Замер FCP/LCP первой загрузки в реальном Chromium (CDP).
 *
 * Зачем: PageSpeed Insights нестабилен (квоты, «simulate»-модель Lantern,
 * очереди), а для регрессий нужен воспроизводимый локальный замер. Скрипт
 * поднимает headless-браузер, эмулирует мобильный экран, сеть и CPU
 * (по умолчанию — как Lighthouse Mobile: 1,6 Мбит/с, RTT 150 мс, CPU ×4),
 * открывает страницы и печатает:
 *   • TTFB / FCP / LCP и сам LCP-элемент (тег + класс);
 *   • время загрузки веб-шрифтов (именно они «удлиняют» LCP у текстового
 *     заголовка: пока не приедет Rubik-Bold, браузер рисует запасной шрифт);
 *   • число запрошенных JS-чанков.
 *
 * Запуск:
 *   node scripts/lcp-check.mjs
 *   node scripts/lcp-check.mjs --base=http://127.0.0.1:3000 --routes=/prices/otdelochnye-raboty
 *   node scripts/lcp-check.mjs --throttle=400 --out=logs/lcp-check.md
 *   node scripts/lcp-check.mjs --browser="C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
 *
 * ⚠️ Windows: браузер по умолчанию — Edge (есть в системе). Chrome/Chromium
 * тоже подойдут — путь можно передать через --browser или CHROME_PATH.
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith('--' + name + '='))
  return hit ? hit.slice(name.length + 3) : fallback
}

const BASE = getArg('base', 'https://glavprofi.ru').replace(/\/+$/, '')
const ROUTES = getArg('routes', '/prices/otdelochnye-raboty')
  .split(',')
  .map((route) => route.trim())
  .filter(Boolean)
const THROTTLE_KBPS = Number(getArg('throttle', '1600'))
const CPU = Number(getArg('cpu', '4'))
const SETTLE_MS = Number(getArg('settle', '15000'))
const OUT = getArg('out', '')

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)

async function resolveBrowser() {
  const explicit = getArg('browser', '')
  if (explicit) return explicit

  for (const candidate of BROWSER_CANDIDATES) {
    try {
      await fs.access(candidate)
      return candidate
    } catch {
      /* пробуем следующий */
    }
  }

  throw new Error(
    'Не найден Chrome/Edge. Укажите путь: --browser="C:\\...\\chrome.exe" или CHROME_PATH',
  )
}

/** Минимальный CDP-клиент поверх встроенного в Node WebSocket. */
function createCdp(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let nextId = 0
  const pending = new Map()
  const listeners = new Set()

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(JSON.stringify(message.error)))
      else resolve(message.result)
      return
    }
    for (const listener of listeners) listener(message)
  }

  return {
    ready: new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = reject
    }),
    send(method, params = {}) {
      nextId += 1
      const id = nextId
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params }))
      })
    },
    on(listener) {
      listeners.add(listener)
    },
    close() {
      ws.close()
    },
  }
}

/** Хук до первой навигации: собираем FCP/LCP так же, как это делает Lighthouse. */
const PERF_HOOK = `
  window.__perf = { lcp: [], paint: [] };
  new PerformanceObserver(function (list) {
    var entries = list.getEntries();
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      window.__perf.lcp.push({
        t: Math.round(entry.startTime),
        size: entry.size,
        tag: entry.element && entry.element.tagName,
        cls: entry.element && entry.element.className,
        text: entry.element && (entry.element.textContent || '').slice(0, 60)
      });
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(function (list) {
    var entries = list.getEntries();
    for (var i = 0; i < entries.length; i++) {
      window.__perf.paint.push({ t: Math.round(entries[i].startTime), n: entries[i].name });
    }
  }).observe({ type: 'paint', buffered: true });
`

const METRICS_EXPRESSION = `(function () {
  var nav = performance.getEntriesByType('navigation')[0];
  var resources = performance.getEntriesByType('resource');
  var fonts = resources
    .filter(function (r) { return r.name.indexOf('/fonts/') !== -1 })
    .map(function (r) {
      return {
        n: r.name.split('/').pop(),
        start: Math.round(r.startTime),
        end: Math.round(r.startTime + r.duration),
        kb: Math.round(r.transferSize / 1024)
      };
    });
  var scripts = resources.filter(function (r) {
    return r.name.indexOf('/_nuxt/') !== -1 && r.name.slice(-3) === '.js';
  });
  return {
    perf: window.__perf,
    ttfb: nav ? Math.round(nav.responseStart) : null,
    dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
    load: nav ? Math.round(nav.loadEventEnd) : null,
    htmlKb: nav ? Math.round(nav.decodedBodySize / 1024) : null,
    fonts: fonts,
    fontKb: fonts.reduce(function (sum, f) { return sum + f.kb; }, 0),
    jsCount: scripts.length
  };
})()`

async function waitForTargets(port) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`)
      const targets = await response.json()
      const page = targets.find((target) => target.type === 'page')
      if (page) return page
    } catch {
      /* браузер ещё стартует */
    }
    await sleep(250)
  }
  throw new Error('Не удалось подключиться к CDP')
}

async function measureRoute(cdp, url) {
  const requests = []
  const errors = []

  cdp.on((message) => {
    if (message.method === 'Network.requestWillBeSent') {
      requests.push(message.params.request.url)
    }
    if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.text || 'exception')
    }
  })

  await cdp.send('Page.navigate', { url })
  await sleep(SETTLE_MS)

  const result = await cdp.send('Runtime.evaluate', {
    returnByValue: true,
    expression: METRICS_EXPRESSION,
  })

  const value = result.result.value || {}
  const lcpEntries = (value.perf && value.perf.lcp) || []
  const paints = (value.perf && value.perf.paint) || []
  const fcpEntry = paints.find((paint) => paint.n === 'first-contentful-paint')
  const lastLcp = lcpEntries.length > 0 ? lcpEntries[lcpEntries.length - 1] : null
  const slowestFont = (value.fonts || []).reduce(
    (slowest, font) => (slowest === null || font.end > slowest.end ? font : slowest),
    null,
  )

  return {
    url,
    ttfb: value.ttfb,
    fcp: fcpEntry ? fcpEntry.t : null,
    lcp: lastLcp ? lastLcp.t : null,
    lcpElement: lastLcp ? `${lastLcp.tag}.${lastLcp.cls || '-'}` : '—',
    lcpText: lastLcp ? lastLcp.text : '',
    fonts: value.fonts || [],
    fontKb: value.fontKb || 0,
    slowestFont,
    jsCount: value.jsCount || 0,
    htmlKb: value.htmlKb,
    requests: requests.length,
    errors,
  }
}
async function main() {
  const browser = await resolveBrowser()
  const port = 9300 + Math.floor(Math.random() * 400)
  const profileDir = path.join(os.tmpdir(), `lcp-check-${port}`)

  console.log(`🔎 ${browser}`)
  console.log(`📶 ${THROTTLE_KBPS} кбит/с, RTT 150 мс, CPU ×${CPU}; маршрутов: ${ROUTES.length}`)

  const child = spawn(
    browser,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-sync',
      '--window-size=412,915',
      'about:blank',
    ],
    { stdio: 'ignore' },
  )

  const rows = []
  let cdp = null

  try {
    const target = await waitForTargets(port)
    cdp = createCdp(target.webSocketDebuggerUrl)
    await cdp.ready

    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU })
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 412,
      height: 915,
      deviceScaleFactor: 1.75,
      mobile: true,
    })
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (THROTTLE_KBPS * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      connectionType: 'cellular3g',
    })
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: PERF_HOOK })

    for (const route of ROUTES) {
      const row = await measureRoute(cdp, `${BASE}${route}`)
      rows.push(row)

      const fontInfo = row.slowestFont
        ? `${row.slowestFont.n} (${row.slowestFont.kb} КБ, до ${row.slowestFont.end} мс)`
        : '—'

      console.log(`\n${route}`)
      console.log(
        `  TTFB ${row.ttfb} мс · FCP ${row.fcp} мс · LCP ${row.lcp} мс · ${row.lcpElement}`,
      )
      console.log(`  шрифты: ${row.fonts.length} файлов, ${row.fontKb} КБ; последний — ${fontInfo}`)
      console.log(`  JS-чанков: ${row.jsCount}; HTML: ${row.htmlKb} КБ; запросов: ${row.requests}`)
      if (row.errors.length > 0) {
        console.log(`  ⚠️ ошибки: ${row.errors.slice(0, 3).join(' | ')}`)
      }
    }
  } finally {
    if (cdp) cdp.close()
    child.kill('SIGKILL')
    await sleep(300)
    await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {})
  }

  if (OUT) {
    const lines = [
      '# LCP-замер (CDP)',
      '',
      `- База: \`${BASE}\``,
      `- Условия: ${THROTTLE_KBPS} кбит/с, RTT 150 мс, CPU ×${CPU}, кэш отключён`,
      `- Дата: ${new Date().toISOString()}`,
      '',
      '| Маршрут | TTFB, мс | FCP, мс | LCP, мс | LCP-элемент | Шрифты | JS |',
      '|---|---|---|---|---|---|---|',
      ...rows.map(
        (row) =>
          `| \`${row.url.replace(BASE, '') || '/'}\` | ${row.ttfb} | ${row.fcp} | ${row.lcp} | \`${row.lcpElement}\` | ${row.fontKb} КБ / ${row.fonts.length} | ${row.jsCount} |`,
      ),
      '',
    ]
    await fs.mkdir(path.dirname(OUT), { recursive: true })
    await fs.writeFile(OUT, lines.join('\n'), 'utf8')
    console.log(`\n💾 Отчёт: ${OUT}`)
  }
}

await main()


