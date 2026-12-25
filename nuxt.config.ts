import { defineNuxtConfig } from 'nuxt/config';
import type { ServerOptions } from 'vite';

/**
 * ⚙️ Host для Vite DevTools RPC-хаба в dev.
 *
 * ⚠️ В Nuxt 4.6+ поле `vite.server.host` намеренно исключено из типов
 * NuxtConfig (`server?: Omit<ServerOptions, 'host' | 'port'>`) — host/port
 * дев-сервера задаются через top-level `devServer` (см. `$development` ниже).
 * Но `@vitejs/devtools` при поднятии отдельного RPC-sidecar (порт 9777) берёт
 * host именно из `viteDevServer.config.server.host`; без него sidecar слушает
 * только loopback и DevTools не работает по LAN-IP.
 *
 * Поэтому Vite-значение держим отдельной переменной с типом Vite
 * `ServerOptions`: excess-property check применяется только к свежим
 * object-литералам, и `host` попадает в `vite.server` без ошибки TS2353.
 */
const devViteServerOptions: ServerOptions = { host: '0.0.0.0' };

/**
 * Микро-трекинг формы: сколько мс форма должна пробыть в кадре, чтобы form_view
 * считался показом (быстрый скролл мимо формы событие не создаёт). Пусто → 1200 мс.
 */
const visitorMicroViewMinMsRaw = process.env.NUXT_PUBLIC_VISITOR_MICRO_VIEW_MIN_MS;
const visitorMicroViewMinMs = visitorMicroViewMinMsRaw ? Number(visitorMicroViewMinMsRaw) : Number.NaN;

/**
 * ⚡ Микро-кэш SSR (Nitro SWR) для публичных страниц, в секундах.
 *
 * По умолчанию ВЫКЛЮЧЕН (`NUXT_HTML_SWR` не задан): включение меняет поведение
 * деплоя — карточки контента из кабинета (цены, кейсы) появляются с задержкой
 * до N секунд, а сразу после `rsync --delete-after` кэшированный HTML может
 * ссылаться на уже удалённые чанки.
 *
 * ⚠️ Персонализация HTML: шапка публичных страниц рендерится на сервере и
 * зависит от авторизации — кнопка «Кабинет» в меню показывается только
 * авторизованным (`app/composables/useIsAuthenticated.ts` → /api/me). SWR-кэш
 * отдаёт HTML ПЕРВОГО рендера всем посетителям, поэтому кнопку увидит не тот,
 * для кого он был собран (ссылка, не персональные данные — но UX разъедется).
 *
 * Включать осознанно: `NUXT_HTML_SWR=60 npm run build` (значение запекается в сборку).
 */
const htmlSwrSeconds = Number(process.env.NUXT_HTML_SWR || 0);
const SWR_ROUTES = [
  '/',
  '/about',
  '/contacts',
  '/projects',
  '/projects/**',
  '/prices/**',
  '/remont-pomescheniy',
  '/remont-pomescheniy/**',
  '/vidy-rabot/**',
];
const swrRouteRules = htmlSwrSeconds > 0
  ? Object.fromEntries(SWR_ROUTES.map((route) => [route, { swr: htmlSwrSeconds }]))
  : {};

/**
 * 🏷️ Метка сборки (ISO). Вычисляется один раз при `nuxt build` и запекается в бандл.
 * Одна и та же строка уходит:
 * - на сервер: runtimeConfig.buildTime (llms.txt) и GET /api/version;
 * - на клиент: runtimeConfig.public.buildVersion (проверка обновления,
 *   app/plugins/app-update.client.ts).
 * При `--skip-build` значение не меняется → ложных уведомлений «новая версия» нет.
 */
const buildTime = new Date().toISOString();

export default defineNuxtConfig({
  app: {
    head: {
      link: [
        // Предзагрузка ОСНОВНЫХ шрифтов первого экрана.
        // ⚠️ Начертания здесь — САБСЕТЫ (`public/fonts/rubik-subset/`, ~21 КБ),
        // а не полные файлы (~64 КБ): см. `scripts/subset-fonts.mjs` и
        // `app/assets/styles/index.scss`. Раньше preload тянул Rubik-Regular,
        // хотя H1 набран font-weight: 700 — браузер стартовал загрузку Bold
        // позже, и заголовок «перещёлкивался» с системного шрифта на Rubik уже
        // после первой отрисовки.
        {
          rel: 'preload',
          href: '/fonts/rubik-subset/Rubik-400.woff2',
          as: 'font',
          type: 'font/woff2',
          crossorigin: 'anonymous'
        },
        {
          rel: 'preload',
          href: '/fonts/rubik-subset/Rubik-700.woff2',
          as: 'font',
          type: 'font/woff2',
          crossorigin: 'anonymous'
        }
      ],
      script: [
        {
          id: 'viewport-init',
          innerHTML: `
            (function() {
              const isMobile = window.innerWidth <= 840;
              document.documentElement.classList.toggle('mobile', isMobile);
              window.addEventListener('resize', () => {
                document.documentElement.classList.toggle('mobile', window.innerWidth <= 840);
              });
            })();
          `,
          type: 'text/javascript',
          tagPriority: 'critical',
          processTemplateParams: true
        }
      ],
      noscript: [
        {
          innerHTML: '<style>.mobile-bottom-nav { display: none; }</style>',
          tagPosition: 'bodyClose'
        }
      ]
    }
  },

  ssr: true,

  typescript: {
    typeCheck: false,
    strict: true,
  },

  // ⚠️ Nuxt 4.6+ резолвит css-энтри как module id, а не относительно nuxt.config:
  // относительные пути './app/...' падают в dev с "Failed to resolve import"
  // (и дают warning NUXT_B5025 при сборке). Поэтому — alias-форма: ~ = app/ (srcDir).
  css: [
    '~/assets/styles/index.scss',
    '~/assets/styles/animations-custom.scss',
    // ⚠️ kp.scss (конструктор КП) здесь БОЛЬШЕ НЕТ: он нужен только /offers/**
    // и подключается в app/components/pages/public/offers/kp/KpPage.vue.
    // Глобально он уезжал в entry-CSS каждой публичной страницы.
  ],

  vite: {
    define: {
      global: 'globalThis',
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV),
    },
    optimizeDeps: {
      include: [
        // ⚠️ `@vue/devtools-core` и `@vue/devtools-kit` здесь БОЛЬШЕ НЕТ.
        // В @nuxt/devtools 4.x (Nuxt 4.7+) ядра нет вовсе, а kit используется
        // версии 9.0.0-rc (nested в `vite-plugin-vue-devtools`) и экспортирует
        // `connectDevtoolsIframeClient`. Если оставить `@vue/devtools-kit`
        // в include, Vite пре-бандлит kit из КОРНЯ (8.2.1 от @vue/devtools-api)
        // для всех импортёров → в браузере падает клиентский entry:
        // «doesn't provide an export named: 'connectDevtoolsIframeClient'»
        // и страница не догидрируется.
        '@telegram-apps/sdk',
        'socket.io-client',
        // echarts собирается модульно (см. app/lib/echarts.ts) — прогреваем именно эти входы.
        'echarts/core',
        'echarts/charts',
        'echarts/components',
        'echarts/renderers',
        'buffer',
        'vue-draggable-plus',
      ],
      exclude: ['jsonwebtoken']
    },
    build: {
      rolldownOptions: {
        external: ['stream', 'url'],
        output: {
          codeSplitting: {
            groups: [
              // zrender — рендерер echarts (~196 КБ). Выносим отдельным чанком, чтобы
              // ни один чанк не превышал порог предупреждения Vite (500 КБ):
              // модульный echarts без сплита — 587 КБ, со сплитом — 379 КБ + 196 КБ.
              // Оба грузятся параллельно и только на страницах с графиками.
              { name: 'zrender', test: /node_modules[\\/]zrender[\\/]/ },
            ],
          },
        },
      },
    },
    plugins: [
      {
        name: 'buffer-polyfill',
        transform(code, id) {
          if (id.includes('socket.io-client')) {
            return {
              code: `import { Buffer } from 'buffer';\n${code}`,
              map: null
            }
          }
          return null
        }
      }
    ],
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `
            @use 'sass:color';
            @use "@/assets/styles/variables.scss" as *;
            @use "@/assets/styles/calculator-vars.scss" as *;
          `
        }
      }
    },
  },

  modules: [
    '@nuxt/icon',
    '@nuxtjs/sitemap',
    '@pinia/nuxt',
  ],

  // 🎨 Иконки (@nuxt/icon v2)
  // ⚠️ Без этой секции клиентский бандл иконок пустой (`init() {}`), и все иконки,
  // отрендеренные ТОЛЬКО на клиенте (шапка/мобильное меню — они client-only),
  // тянутся с `api.iconify.design` отдельным сторонним запросом в рантайме.
  // `scan: true` вырезает в клиентский бандл только реально используемые иконки
  // (лимит 256 КБ — страховка от раздувания).
  // `serverBundle.collections` — только используемые коллекции: раньше в Nitro
  // уезжали ВСЕ установленные @iconify-json/* (~40 МБ JSON в памяти процесса).
  icon: {
    // ⚡ `mode: 'svg'` ОБЯЗАТЕЛЕН: в @nuxt/icon 2.x значение по умолчанию —
    // `'css'`, и в нём SSR отдаёт пустой `<span class="iconify i-mdi:…">`
    // без SVG и без правил `.iconify` в CSS (стили приходят только с клиентским
    // бандлом иконок). Итог на бою: 456 пустых span в разметке, иконки
    // появлялись лишь после гидратации → визуальный скачок и лишний вес.
    // В svg-режиме компонент делает onServerPrefetch → иконки попадают в HTML
    // инлайном из serverBundle (см. node_modules/@nuxt/icon/dist/runtime/components/svg.js).
    mode: 'svg',
    clientBundle: {
      scan: true,
      sizeLimitKb: 256,
    },
    serverBundle: {
      collections: ['mdi', 'material-symbols', 'solar', 'ph', 'bx', 'bxl', 'lucide', 'weui'],
    },
  },

  // 🌐 Адрес сайта для <loc> в sitemap.xml (nuxt-site-config → site.url).
  // ⚠️ Опции `sitemap.hostname` НЕ существует ни в v7, ни в v9 — она молча
  // игнорировалась, и модуль подставлял адрес из заголовка Host запроса.
  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || 'https://glavprofi.ru',
  },

  // ⚠️ @nuxtjs/sitemap v9. Опции `routes` (v6), `gzip` и `strictNuxtPagePaths`
  // НЕ существуют и молча игнорировались — из-за этого в sitemap.xml не попадали
  // /prices/* и /projects/<slug>.
  // • Статические страницы модуль собирает сам из app/pages (nuxt:pages).
  // • Динамические разделы отдаёт источник /api/__sitemap__/urls (server/api/__sitemap__/urls.get.ts).
  sitemap: {
    // Кэш готового sitemap.xml на сервере (сек). Источник URL кэшируется отдельно.
    cacheMaxAgeSeconds: 60 * 60,
    exclude: [
      '/cabinet',
      '/cabinet/**',
      '/login',
      '/api',
      '/api/**',
      '/access-denied',
      '/telegram',
      // Реквизиты: обе страницы отдают robots noindex (ИП и ООО действуют
      // параллельно, переход плавный), в карте сайта им делать нечего.
      // Редиректа между ними нет — ссылки клиентам уходят напрямую.
      '/requisites',
      '/requisites-ip',
      // Партнёрский лендинг в разработке — noindex до запуска.
      // Вложенные страницы (/partner/register и будущие) тоже отдают robots
      // noindex, nofollow (app/pages/partner/*.vue), поэтому закрываем их
      // паттерном /** — одиночный путь модуль матчит только точно, и
      // /partner/register иначе попадал в sitemap.xml.
      '/partner',
      '/partner/**',
      // /offers/** — коммерческие предложения (app/pages/offers): сметы для конкретных
      // клиентов, не для индексации. Страницы уже отдают robots noindex, nofollow;
      // здесь убираем их из карты сайта. Паттерн покрывает и /offers, и все вложенные.
      '/offers/**',
    ],
    sources: ['/api/__sitemap__/urls'],
  },
  
  nitro: {
    preset: 'node-server',
    experimental: {
      websocket: true,
    },
    externals: {
      // trace: true,
      // 🔥 Условная логика: false в dev, true в prod
      trace: process.env.NODE_ENV !== 'development',
      inline: ['jsonwebtoken'],
      external: [
        'mysql2',
        'mysql2/promise',
        'drizzle-orm',
        'drizzle-orm/mysql2',
        'drizzle-orm/mysql-core',
        'sharp',
        'bcryptjs',
        'nodemailer',
        'node-cron',
        'node-telegram-bot-api',
        'socket.io',
        'echarts',
        '@telegram-apps/sdk',
        'zod',
        'lru-cache',
      ],
    },
    typescript: {
      strict: true,
    },
    routeRules: {
      // ⚡ Микро-кэш SSR (только если задан NUXT_HTML_SWR при сборке)
      ...swrRouteRules,

      // 🔥 ПУБЛИЧНЫЕ HTML-страницы
      // Раньше здесь стояло `no-store`, и это:
      //   • полностью отключало bfcache в Chrome/Firefox → «назад» = полная перезагрузка;
      //   • запрещало любой кэш на прокси/CDN, хотя HTML одинаков для всех
      //     (шапка рендерится на клиенте, персональных данных в разметке нет).
      // `max-age=0, must-revalidate` оставляет свежесть (каждый заход — 304), но кэш разрешён.
      // ⚠️ Сейчас шапка рендерится на сервере и слегка персонализирована: кнопка
      // «Кабинет» в меню есть только у авторизованных (useIsAuthenticated → /api/me).
      // Персональных данных в разметке нет (одна ссылка), но перед включением
      // общего кэша (NUXT_HTML_SWR / CDN) учитывайте, что HTML уже не «для всех».
      '/**': {
        headers: {
          'Cache-Control': 'public, max-age=0, must-revalidate'
        }
      },

      // 🔒 Кабинет и служебные страницы — не кэшируем и не индексируем
      '/cabinet': {
        cors: true,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        }
      },
      '/cabinet/**': {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        }
      },
      '/login': {
        cors: true,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        }
      },

      '/api/**': {
        cors: true,
        headers: {
          // ⚠️ Правило `/**` выше отдаёт `public, …` — для API это недопустимо:
          // ответы могут содержать данные пользователя. Явно запрещаем кэш.
          'Cache-Control': 'private, no-store',
          'Access-Control-Allow-Origin': process.env.NODE_ENV === 'production' 
            ? 'https://glavprofi.ru' 
            : 'http://192.168.31.244:3000',
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      },
      // ⚙️ Корень раздела настроек — родительский маршрут без контента,
      // ведём на первый подраздел (личные настройки)
      '/cabinet/settings': {
        redirect: { to: '/cabinet/settings/personal', statusCode: 302 }
      },
      // Диагностика переименована: /cabinet/testpage → /cabinet/diagnostics
      // (старые закладки админов продолжают работать)
      '/cabinet/testpage': {
        redirect: { to: '/cabinet/diagnostics', statusCode: 301 }
      },
      // /prices (без категории) раньше отдавал 404 — ведём на основную категорию прайса
      '/prices': {
        redirect: { to: '/prices/otdelochnye-raboty', statusCode: 301 }
      },
      '/prices/floor': {
        redirect: { to: '/prices/otdelochnye-raboty', statusCode: 301 }
      },
      '/prices/walls': {
        redirect: { to: '/prices/otdelochnye-raboty', statusCode: 301 }
      },
      '/prices/ceiling': {
        redirect: { to: '/prices/otdelochnye-raboty', statusCode: 301 }
      },
      '/prices/other': {
        redirect: { to: '/prices/otdelochnye-raboty', statusCode: 301 }
      },
      '/commerc': {
        redirect: { to: '/remont-pomescheniy', statusCode: 301 }
      },
      // /vidy-rabot — НЕ отдельный хаб. Единственная точка входа в «виды работ» —
      // блок WorksGrid (#works-grid) на /remont-pomescheniy.
      // Правило матчит только точный путь: дочерние /vidy-rabot/<slug> продолжают
      // работать как обычные страницы (cross-linking, canonical, sitemap).
      '/vidy-rabot': {
        redirect: { to: '/remont-pomescheniy', statusCode: 301 }
      },
    }
  },
  // 🔧 DEV-ONLY: физические /uploads/** отдаёт nginx прод-сервера
  // (alias /var/www/glavprofi_ru_usr40/data/www/uploads/), а Nitro этот путь не обслуживает
  // и отвечает 404 "Page not found". В dev проксируем /uploads/** туда же, чтобы URL картинок
  // оставались относительными — идентично продакшену. В прод-сборку правило не попадает
  // (Nuxt мержит $development только при NODE_ENV=development). См. .env → NUXT_DEV_UPLOADS_ORIGIN.
  $development: {
    // 🖧 Дев-сервер слушает все интерфейсы (доступ по LAN-IP: 192.168.x.x:3000).
    //
    // ⚠️ В Nuxt 4.6+ host/port дев-сервера задаются ЗДЕСЬ (`devServer`), а не в
    // `vite.server`: Nuxt владеет listener'ом и синхронизирует его с HMR и
    // DevTools, а `vite.server.host`/`port` намеренно исключены из типов
    // NuxtConfig (schema: Omit<ServerOptions, 'host' | 'port'>) — прежняя запись
    // `vite: { server: { host } }` давала ошибку typecheck TS2353.
    // Дублируем host в Vite-конфиг (через devViteServerOptions) ТОЛЬКО потому,
    // что @vitejs/devtools читает `viteDevServer.config.server.host` для
    // RPC-sidecar'а (порт 9777): без него sidecar слушает loopback, и при
    // открытии стенда по LAN-IP панель DevTools открывается, но КАЖДЫЙ RPC
    // падает с «refused».
    // ⚠️ Побочный эффект: DevTools-RPC доступен из сети (там есть доступ к
    // файлам/терминалу), поэтому не оставляйте это в недоверенной сети.
    devServer: {
      host: '0.0.0.0',
    },
    vite: {
      server: devViteServerOptions,
    },
    routeRules: {
      '/uploads/**': {
        proxy: `${(process.env.NUXT_DEV_UPLOADS_ORIGIN || 'https://glavprofi.ru').replace(/\/+$/, '')}/uploads/**`,
      },
    },
  },

  plugins: [
    // ⚡ .client-суффикс обязателен: скрипт метрики работает только в браузере,
    // раньше плагин собирался и в серверный бандл (лишний вес + мёртвый код).
    '~/plugins/yandexMetrica.client.js',
    '~/plugins/analytics.client.ts',
    '~/plugins/telegram.client.ts',
    '~/plugins/socket.client.ts',
    // 🏷️ Проверка новой версии сайта после деплоя + самовосстановление при
    // ошибке загрузки чанка (устаревший билд). Идёт ПОСЛЕ socket.client.ts:
    // переподключение сокета после рестарта — самый быстрый сигнал о деплое.
    '~/plugins/app-update.client.ts',
    // ⚠️ `buffer.client.ts` здесь больше НЕТ: полифилл `window.Buffer` нужен
    // только socket.io-client и ставится в `services/socket.service.ts`
    // (модуль грузится динамически и только при наличии токена). Отдельный
    // плагин выполнялся на каждой странице и тянул чанк `buffer` анонимам.
  ],

  runtimeConfig: {
    // 📅 Дата-время сборки (ISO). Запекается в бандл при `nuxt build`
    // (значение вычисляется в момент сборки, не в рантайме).
    // Используется в /llms.txt и /llms-full.txt как «Сайт собран: … (МСК)»
    // и в GET /api/version (server/api/version.get.ts) — метка для клиентской
    // проверки обновления после деплоя.
    buildTime,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramChatId: process.env.TELEGRAM_CHAT_ID,
    // 🔎 DaData (подсказки/реквизиты для модуля счетов).
    // Токен ТОЛЬКО на сервере: запросы идут через /api/dadata/*.
    // apiKey — подсказки и findById/party; secretKey — только стандартизация
    // адресов (cleaner.dadata.ru, платно), для реквизитов не нужен.
    dadata: {
      apiKey: process.env.DADATA_API_KEY || '',
      secretKey: process.env.DADATA_SECRET_KEY || '',
    },
    // 📊 Яндекс Вебмастер (раздел «Аналитика»: расширенная выгрузка поисковых запросов).
    // Только сервер: токен в браузер не попадает. См. server/services/yandexWebmaster.
    // regionIds — через запятую; по умолчанию Рязанская область (10776) и Москва с областью (1).
    yandexWebmaster: {
      token: process.env.YANDEX_WEBMASTER_TOKEN || '',
      userId: process.env.YANDEX_WEBMASTER_USER_ID || '',
      hostId: process.env.YANDEX_WEBMASTER_HOST_ID || '',
      regionIds: process.env.YANDEX_WEBMASTER_REGION_IDS ?? '10776,1',
    },

    email: {
      host: process.env.NUXT_EMAIL_HOST,
      port: Number(process.env.NUXT_EMAIL_PORT) || 465,
      secure: process.env.NUXT_EMAIL_SECURE === 'true',
      user: process.env.NUXT_EMAIL_USER,
      pass: process.env.NUXT_EMAIL_PASS,
      to: process.env.NUXT_EMAIL_TO,
      from: process.env.NUXT_EMAIL_FROM || 'noreply@glavprofi.ru',
    },
    public: {
      // 🗺️ Ключ JavaScript API Яндекс.Карт (карты на /projects и /contacts).
      // Компоненты берут его через useYandexMaps() → runtimeConfig.public.
      // Переопределяется без пересборки: NUXT_PUBLIC_YANDEX_MAPS_API_KEY.
      // ⚠️ Реклама: баннеры показывает Виджет/Конструктор Яндекс Карт, поэтому
      // iframe-виджет на /contacts заменён на JS API. Если когда-нибудь
      // понадобится виджет — ключ должен быть привязан к тарифу
      // «Базовый (без рекламы)» и к домену в Кабинете разработчика.
      yandexMapsApiKey: process.env.NUXT_PUBLIC_YANDEX_MAPS_API_KEY ||
        'dda27b6a-e4c6-4d25-835b-846135ea9c2b',
      // 📊 Google Analytics 4 (G-XXXXXXX). Пусто → GA не загружается вообще.
      // Переопределяется в рантайме через NUXT_PUBLIC_GA_ID (без пересборки).
      // ⚠️ gtag.js = 532 КБ (183 КБ gzip), поэтому грузится ЛЕНИВО и только в prod —
      // см. app/plugins/analytics.client.ts. В <head> тега нет намеренно.
      googleAnalyticsId: process.env.NUXT_PUBLIC_GA_ID || '',
      yandexMetricaId: process.env.YANDEX_METRICA_ID,
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 
        (process.env.NODE_ENV === 'production' 
          ? 'https://glavprofi.ru' 
          : `http://${process.env.NUXT_HOST || '0.0.0.0'}:${process.env.PORT || 3000}`),
      uploadsBaseUrl: process.env.NUXT_PUBLIC_UPLOADS_BASE_URL || '',
      // ✅ P7: единый источник правды для адреса сокет-сервера.
      // Клиент: services/socket.service.ts → resolveSocketUrl()
      // Сервер (dev): server/socket/dev.ts → resolveSocketPort()
      // Переопределение: NUXT_PUBLIC_SOCKET_PORT / NUXT_PUBLIC_SOCKET_URL.
      socketPort: Number(process.env.SOCKET_PORT || process.env.NUXT_PUBLIC_SOCKET_PORT) || 3001,
      // Явный адрес сокет-сервера (если он не на том же origin, например dev-стенд).
      // Пусто → клиент строит адрес сам: prod — window.location, dev — hostname:порт.
      socketUrl: process.env.NUXT_PUBLIC_SOCKET_URL || '',
      // 📊 Микро-трекинг форм (form_view / form_focus / form_typing) — см.
      // app/composables/visitor/trackerFormMicro.ts. Включён по умолчанию;
      // выключить полностью: NUXT_PUBLIC_VISITOR_MICRO_TRACKING=false.
      visitorMicroTracking: process.env.NUXT_PUBLIC_VISITOR_MICRO_TRACKING !== 'false',
      // Опциональный allowlist подписей форм (как source у form_open), через запятую:
      // NUXT_PUBLIC_VISITOR_MICRO_SOURCES="Футер — обратный звонок,Hero-форма: Офисы"
      visitorMicroSources: process.env.NUXT_PUBLIC_VISITOR_MICRO_SOURCES || '',
      // Сколько мс форма должна пробыть в кадре, чтобы form_view считался показом.
      // Защита от спама «вовлечений» при обычном пролистывании страницы: 0 — сразу.
      visitorMicroViewMinMs: Number.isFinite(visitorMicroViewMinMs) && visitorMicroViewMinMs >= 0
        ? visitorMicroViewMinMs
        : 1200,
      // 🧭 UX-сигналы посетителей (вкладка «Поведение» в /cabinet/analytics):
      // тепловая карта кликов, rage/dead clicks, секции-ориентиры, поля форм.
      // См. app/composables/visitor/uxQueue.ts. Включены по умолчанию;
      // выключить: NUXT_PUBLIC_VISITOR_UX_TRACKING=false.
      visitorUxTracking: process.env.NUXT_PUBLIC_VISITOR_UX_TRACKING !== 'false',
      // Ошибки клиента (window.onerror / unhandledrejection) — часть UX-сбора.
      // Выключить отдельно: NUXT_PUBLIC_VISITOR_ERROR_TRACKING=false.
      visitorErrorTracking: process.env.NUXT_PUBLIC_VISITOR_ERROR_TRACKING !== 'false',
      // 🏷️ Метка сборки для клиента (та же строка, что runtimeConfig.buildTime и /api/version).
      // Клиент сверяет её с ответом /api/version и после деплоя предлагает обновиться
      // (app/plugins/app-update.client.ts).
      // ⚠️ Не переопределять через env: значение должно запекаться при `nuxt build`.
      buildVersion: buildTime,
    },
    private: {
      dbHost: process.env.NUXT_DB_HOST,
      dbPort: Number(process.env.NUXT_DB_PORT),
      dbUser: process.env.NUXT_DB_USER,
      dbPassword: process.env.NUXT_DB_PASSWORD,
      dbName: process.env.NUXT_DB_NAME,
      jwtSecret: process.env.NUXT_JWT_SECRET,
    }
  },

  compatibilityDate: '2026-03-13',

  alias: {
    'shared': '~~/shared',
    'stores': '~~/stores',
    'services': '~~/services',
  },

  // 🛠️ @nuxt/devtools 4.x — это НЕ старое приложение DevTools, а оболочка над
  // Vite DevTools (@vitejs/devtools + @devframes/hub + vite-plugin-vue-devtools 9-rc).
  // Панель = группа «Nuxt» внутри Vite DevTools; сам Nuxt-клиент отдаётся
  // статикой по /__nuxt_devtools__/client/ (production-сборка @nuxt/devtools-assets).
  // ⚠️ Host дев-сервера задаётся через `devServer.host`, а host RPC-sidecar'а
  // хаба (порт 9777) — через `vite.server.host` (`devViteServerOptions`);
  // см. комментарии в `$development` выше (без них DevTools не работает по LAN-IP).
  devtools: {
    enabled: true,
    timeline: {
      enabled: true,
    },
    // ⚠️ Code Server включён в devtools 4.x ПО УМОЛЧАНИЮ и при первом открытии
    // вкладки скачивает бинарь code-server (на Windows это чаще всего падает и
    // засоряет панель ошибками). Для работы с кодом хватает «Open in editor».
    codeServer: {
      enabled: false,
    },
    // ℹ️ Остальные интеграции оставлены включёнными, но требуют доп. условий:
    // • viteInspect — нужен peer `vite-plugin-inspect` (не установлен), иначе
    //   вместо панели показывается лаунчер «Install»;
    // • Nuxt SEO (nuxtseo-devtools-host) при первом открытии СОБИРАЕТ свой Nuxt-SPA
    //   дочерним процессом и до готовности показывает заглушку;
    // • vueDevTools — это vite-plugin-vue-devtools 9.0.0-rc, шумный по определению.
    // Отключить любую из них: viteInspect: false / dataInspector: false /
    // componentInspector: false / vueDevTools: false.
  },
});
