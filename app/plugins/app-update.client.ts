// app/plugins/app-update.client.ts
/**
 * 🏷️ Проверка новой версии сайта после деплоя + самовосстановление при ошибке чанка.
 *
 * Зачем: деплой (`.devops/deploy/deploy.sh`) заменяет `.output` на сервере, а у
 * пользователя может быть открыта вкладка со старым бандлом. Раньше он узнавал
 * об обновлении только по F5, а если старые чанки успевали удалиться — ловил
 * 404 на `_nuxt/*.js` (сломанный роутер/белый экран).
 *
 * Что делает:
 * 1. Сверяет `runtimeConfig.public.buildVersion` (запечена в бандл при сборке)
 *    с `GET /api/version` (runtimeConfig.buildTime на сервере). Если разошлись —
 *    показывает не закрывающееся само уведомление «Вышла новая версия сайта»
 *    с кнопкой «Обновить» (stores/notifications + UiNotificationsContainer).
 *    Триггеры: app:mounted + requestIdleCallback, интервал 3 мин (только у
 *    видимой вкладки), visibilitychange, online и переподключение сокета
 *    (после PM2 reload сокет авторизованного переподключается сам — это самый
 *    быстрый сигнал о деплое, серверных изменений не требует).
 * 2. Ловит ошибки загрузки чанков (`vite:preloadError`, `router.onError`) и один
 *    раз перезагружает страницу на свежий билд (анти-цикл — app/utils/appUpdate.ts).
 *
 * ⚠️ Авто-перезагрузку скрытых вкладок намеренно НЕ делаем: в фоновой вкладке
 * может быть несохранённая форма. Пользователь обновляется кнопкой.
 * ⚠️ Кэш ответа запрещён (cache: 'no-store' + Cache-Control на сервере): иначе
 * после деплоя можно было бы получить старую метку и не увидеть уведомление.
 */
import { defineNuxtPlugin, useRuntimeConfig } from 'nuxt/app'
import { watch } from 'vue'
import { useRouter } from 'vue-router'
import { useNotificationStore } from 'stores/notifications'
import { useSocketStore } from 'stores/socket'
import {
  canReloadOnChunkError,
  CHUNK_RELOAD_GUARD_KEY,
  isChunkLoadError,
  isVersionChanged,
  shouldCheckNow
} from '~/utils/appUpdate'

/** Эндпоинт с меткой текущей сборки (server/api/version.get.ts). */
const VERSION_URL = '/api/version'
/** Как часто проверять версию у открытой (видимой) вкладки. */
const CHECK_INTERVAL_MS = 3 * 60 * 1000
/** Минимальный зазор между проверками (триггеры могут сработать пачкой). */
const MIN_CHECK_GAP_MS = 60 * 1000
/** Сколько максимум ждём окно простоя main thread для первой проверки (как в analytics). */
const IDLE_TIMEOUT_MS = 4000
/** Fallback для браузеров без requestIdleCallback (Safari < 16.4). */
const IDLE_FALLBACK_MS = 1500

export default defineNuxtPlugin((nuxtApp) => {
  // ⛔ Только клиент (плагин и так .client, но страхуемся от SSR-вызовов window)
  if (!process.client) return

  const config = useRuntimeConfig()
  const currentVersion = String(config.public.buildVersion || '')
  const notificationStore = useNotificationStore()

  let lastCheckAt = 0
  let inFlight: Promise<void> | null = null
  /** Для какой версии сервера уже показали уведомление (не дублируем на каждом опросе). */
  let notifiedFor: string | null = null

  function reloadPage(): void {
    window.location.reload()
  }

  function notifyUpdate(serverVersion: string): void {
    if (notifiedFor === serverVersion) return
    notifiedFor = serverVersion

    if (import.meta.dev) {
      console.log('[AppUpdate] 🏷️ Доступна новая версия:', serverVersion, '(текущая:', currentVersion, ')')
    }

    notificationStore.show({
      type: 'info',
      title: 'Вышла новая версия сайта',
      message: 'Обновите страницу, чтобы получить последние изменения.',
      // Не скрываем сами: пользователь обновляется, когда ему удобно
      // (в кабинете могут быть несохранённые формы).
      duration: 0,
      actions: [
        {
          text: 'Обновить',
          closeOnAction: true,
          onClick: reloadPage
        }
      ]
    })
  }

  /** Запрос метки сборки. Ошибки сети/рестарта (502) — не ошибка для пользователя. */
  async function fetchVersion(): Promise<string | null> {
    try {
      const response = await fetch(VERSION_URL, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      })
      if (!response.ok) return null
      const data = await response.json() as { version?: unknown }
      return typeof data?.version === 'string' ? data.version : null
    } catch {
      return null
    }
  }

  /**
   * Сверить версию с сервером.
   * @param force мимо троттлинга (переподключение сокета — точный сигнал деплоя)
   */
  function checkVersion(force = false): Promise<void> {
    if (!currentVersion) return Promise.resolve()

    const now = Date.now()
    if (!force && !shouldCheckNow(lastCheckAt, now, MIN_CHECK_GAP_MS)) return Promise.resolve()
    if (inFlight) return inFlight

    lastCheckAt = now
    inFlight = fetchVersion()
      .then((serverVersion) => {
        if (serverVersion && isVersionChanged(currentVersion, serverVersion)) {
          notifyUpdate(serverVersion)
        }
      })
      .finally(() => {
        inFlight = null
      })

    return inFlight
  }

  // ============================================
  // 🛠️ САМОВОССТАНОВЛЕНИЕ ПРИ ОШИБКЕ ЗАГРУЗКИ ЧАНКА
  // ============================================
  // Старый HTML/SPA ссылается на `_nuxt/*.js`, которого уже нет (деплой удалил
  // чанк по истечении grace-срока) → вместо белого экрана/сломанного роутера
  // одна перезагрузка на свежий билд. Анти-цикл: не чаще раза в минуту.

  function reloadOnceOnChunkError(): void {
    let storage: Storage | null = null
    try {
      storage = window.sessionStorage
    } catch {
      storage = null
    }
    if (!canReloadOnChunkError(storage, Date.now())) return
    reloadPage()
  }

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    reloadOnceOnChunkError()
  })

  const router = useRouter()
  router.onError((error) => {
    if (isChunkLoadError(error)) reloadOnceOnChunkError()
  })

  // ============================================
  // 🚀 ТРИГГЕРЫ ПРОВЕРКИ ВЕРСИИ
  // ============================================

  // Гидратация завершена: страница успешно загрузилась — снимаем анти-цикл-метку
  // (чтобы следующий деплой снова мог восстановить вкладку) и делаем первую
  // проверку в простое main thread (вне критического пути LCP/TBT).
  nuxtApp.hook('app:mounted', () => {
    try {
      window.sessionStorage.removeItem(CHUNK_RELOAD_GUARD_KEY)
    } catch {
      // sessionStorage недоступен — не критично
    }

    const schedule = () => { void checkVersion() }
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(schedule, { timeout: IDLE_TIMEOUT_MS })
    } else {
      window.setTimeout(schedule, IDLE_FALLBACK_MS)
    }
  })

  // Периодическая проверка — только когда вкладка видима: фоновая не тратит
  // сеть, а при возврате в неё проверку сделает visibilitychange.
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void checkVersion()
  }, CHECK_INTERVAL_MS)

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkVersion()
  })

  window.addEventListener('online', () => { void checkVersion() })

  // Переподключение сокета после деплоя (PM2 reload рвёт соединение, клиент
  // переподключается сам) — мгновенный сигнал, что сборка сменилась.
  const socketStore = useSocketStore()
  watch(
    () => socketStore.isConnected,
    (connected, wasConnected) => {
      if (connected && wasConnected === false) void checkVersion(true)
    }
  )
})
