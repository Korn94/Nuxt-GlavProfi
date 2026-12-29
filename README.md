# 🏗️ ГлавПрофи — CRM для строительной компании

<div align="center">

![Nuxt](https://img.shields.io/badge/Nuxt-4.7.1-00DC82?style=for-the-badge&logo=nuxt.js)
![Vue](https://img.shields.io/badge/Vue-3-4FC08D?style=for-the-badge&logo=vue.js)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0.3-3178C6?style=for-the-badge&logo=typescript)
![Pinia](https://img.shields.io/badge/Pinia-4.1.0-ffe975?style=for-the-badge&logo=pinia)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8.4-010101?style=for-the-badge&logo=socket.io)

**Версия 3.1** | [glavprofi.ru](https://glavprofi.ru)

</div>

---

## 📋 О проекте

**ГлавПрофи** — современная CRM-система для управления строительной компанией с публичным сайтом и административной панелью. Система обеспечивает полный цикл управления: от привлечения клиентов до завершения объектов и аналитики.

### ✨ Ключевые возможности

| Модуль | Описание |
|--------|----------|
| 🏢 **Объекты** | Управление строительными объектами, статусы, сроки, финансы |
| 📋 **Доски задач (Kanban)** | Папки → доски → колонки, задачи с подзадачами и комментариями |
| 👥 **Контрагенты** | База заказчиков, подрядчиков, исполнителей |
| 💰 **Финансы** | Учёт доходов, расходов, балансов, зарплатных отчислений |
| 📦 **Материалы** | Контроль закупок и использования материалов |
| 📊 **Аналитика** | Отчёты, дашборды, метрики эффективности |
| 🔔 **Уведомления** | Real-time уведомления через WebSocket + Telegram-интеграция |
| 👤 **Онлайн-статусы** | Отслеживание активности пользователей в системе |

---

## 🛠️ Технологический стек

### Frontend
- **Nuxt 4** — Vue-фреймворк с SSR
- **Vue 3** — реактивный фреймворк
- **TypeScript** — типобезопасность
- **Pinia** — управление состоянием
- **Socket.IO Client** — WebSocket-соединение
- **Vue3-DnD** — drag-and-drop для Kanban
- **ECharts** — визуализация данных
- **Sass** — стилизация
- **Nuxt Icon** — иконки (Material Symbols, FontAwesome, Solar)

### Backend
- **Nuxt Server** — API-сервер
- **Drizzle ORM** — работа с БД
- **MySQL** — реляционная база данных
- **Socket.IO** — WebSocket-сервер
- **JWT** — аутентификация
- **bcryptjs** — хеширование паролей
- **node-cron** — планировщик задач
- **LRU Cache** — кэширование

### DevOps & Tools
- **Drizzle Kit** — миграции БД
- **Vite** — сборка
- **Vue TSC** — проверка типов

---

## 📁 Структура проекта

```
/workspace
├── app/                      # Frontend (Nuxt)
│   ├── assets/              # Стили, шрифты, изображения
│   ├── components/          # Vue-компоненты
│   ├── composables/         # Композаблы
│   ├── layouts/             # Макеты страниц
│   ├── middleware/          # Middleware навигации
│   ├── pages/               # Страницы приложения
│   │   ├── cabinet/         # Админ-панель (CRM)
│   │   ├── prices/          # Страница цен
│   │   ├── projects/        # Портфолио
│   │   └── ...              # Публичные страницы
│   ├── plugins/             # Плагины Nuxt
│   └── types/               # TypeScript-типы
│
├── server/                   # Backend
│   ├── api/                 # REST API endpoints
│   │   ├── auth/            # Аутентификация
│   │   ├── boards/          # Доски и задачи
│   │   ├── objects/         # Объекты
│   │   ├── contractors/     # Контрагенты
│   │   ├── expenses/        # Расходы
│   │   ├── materials/       # Материалы
│   │   ├── analytics/       # Аналитика
│   │   └── ...              # Другие модули
│   ├── db/                  # Работа с БД
│   │   ├── schema.ts        # Схема Drizzle (30+ таблиц)
│   │   ├── relations.ts     # Связи между таблицами
│   │   └── index.ts         # Подключение к БД
│   └── sockets/             # WebSocket обработчики
│
├── stores/                   # Pinia stores
│   ├── auth/                # Аутентификация
│   ├── boards/              # Доски задач
│   ├── settings/            # Настройки
│   ├── notifications.ts     # Уведомления
│   ├── online.ts            # Онлайн-статусы
│   ├── socket/              # WebSocket store
│   └── users.ts             # Пользователи
│
├── services/                 # Сервисы
│   ├── helpers/             # Вспомогательные функции
│   └── socket.service.ts    # WebSocket сервис
│
├── migrations/               # Миграции БД (30+ миграций)
├── public/                   # Статические файлы
├── drizzle.config.ts         # Конфигурация Drizzle
├── nuxt.config.ts           # Конфигурация Nuxt
├── package.json             # Зависимости
└── tsconfig.json            # TypeScript конфиг
```

---

## 🚀 Быстрый старт

### Требования
- Node.js 24.24.0 (LTS Krypton) — одна и та же версия локально и на проде (см. `.nvmrc`)
- MySQL >= 8.0
- npm или yarn

### Установка

1. **Клонирование репозитория**
```bash
git clone <repository-url>
cd glavprofi
```

2. **Установка зависимостей**
```bash
npm install
```

3. **Настройка переменных окружения**

Создайте файл `.env` в корне проекта:

```env
# Database
NUXT_DB_HOST=localhost
NUXT_DB_PORT=3306
NUXT_DB_USER=root
NUXT_DB_PASSWORD=your_password
NUXT_DB_NAME=glavprofi

# JWT Secret
NUXT_JWT_SECRET=your_super_secret_jwt_key

# Telegram Bot (опционально)
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_WEBHOOK_URL=https://your-domain.com/api/telegram

# App
NUXT_PUBLIC_SITE_URL=https://glavprofi.ru
NODE_ENV=development
```

4. **Миграции базы данных**
```bash
# Создать миграции
npm run migrate:generate

# Применить миграции
npm run migrate

# Или всё сразу
npm run migrate:all
```

5. **Запуск в режиме разработки**
```bash
npm run dev
```

Приложение будет доступно по адресу: `http://localhost:3000`

6. **Сборка для продакшена**
```bash
npm run build
npm run start
```

---

## 📡 API Endpoints

### Аутентификация
| Метод | Endpoint | Описание |
|-------|----------|----------|
| POST | `/api/auth/login` | Вход пользователя |
| POST | `/api/auth/logout` | Выход из системы |
| GET | `/api/me` | Получить текущий профиль |

### Персональные настройки (тема, уведомления)
| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | `/api/settings` | Эффективные настройки текущего пользователя (дефолты + переопределения) |
| PUT | `/api/settings` | Частичное обновление (`{ patch }`; `null` у ключа = сброс к дефолту) |
| POST | `/api/settings/reset` | Сброс всех настроек к значениям по умолчанию |

> Хранение — таблица `user_settings` (одна строка на пользователя, JSON с переопределениями).
> Реестр настроек (дефолты, Zod-схемы, нормализация) — `shared/types|constants|utils/userSettings.ts`:
> новая настройка добавляется в реестр без миграции БД.

### Доски задач (Kanban)

> Модуль v2: папки → доски → колонки → задачи (+ плоские подзадачи, комментарии).
> Положение задачи — только `columnId`; у колонки тип `kind` (`todo`/`doing`/`done`) —
> по нему считаются открытые/завершённые задачи (в т.ч. сводка дашборда).
> Приоритет задачи — целое число 1..10 (по умолчанию 5; при миграции со старой
> 4-уровневой шкалы: `low→2, medium→5, high→8, urgent→10`). На карточке задачи —
> тонкая линия из 10 сегментов, в модалке задачи и форме создания — ползунок с 10 точками
> (`TaskPriorityScale.vue`); зоны: 1–3 низкий, 4–6 средний, 7–8 высокий, 9–10 критический.
> Контракт (DTO, zod-схемы, realtime) — `shared/types/boards.ts`, логика — `server/services/boards/`,
> тонкие ручки — `server/api/boards/**`. Доступ — право страницы `boards`
> (view / create / edit / delete / special — для порядка drag & drop).
> UI — `app/components/pages/Cabinet/Boards/`, состояние — стор `boards` (`stores/boards/index.ts`).
>
> Исполнители задачи (до 10 на задачу) — таблица `boards_task_assignees` (уникальная пара
> `task_id + user_id`), в API — поле `assigneeIds` (массив ID, заменяет набор целиком;
> `null`/`[]` — снять всех, не передано — не менять) и `assignees: BoardAssigneeDto[]` в DTO задачи.
> `boards_tasks.assigned_to` остаётся зеркалом первого исполнителя (обратная совместимость).
> Справочник для выбора — `GET /api/boards/assignees` (право `boards:view`, активные пользователи
> кроме партнёров); UI — `TaskAssignees.vue` (модалка задачи и быстрое создание в колонке),
> на карточке — чипы исполнителей (`TaskCard.vue`).
>
> 🔔 Подписки на доски (таблица `board_subscribers`, миграция `0059`): пользователь «следит» за
> доской и получает её события помимо персональных (исполнитель/автор задачи). UI — колокольчик
> в шапке доски (`Board.vue`: `PUT /api/boards/:id/subscription`, право `boards:view`), список
> подписчиков и добавление/удаление — в настройках доски (секция «Подписки на доску»,
> `BoardSubscribers.vue`, мутации — `boards:edit`), «Мои подписки» + тонкая настройка типов по
> доске — карточка в `/cabinet/settings/personal`. В `BoardDto` — `isSubscribed` (текущий
> пользователь) и `subscribersCount`. Автоподписка: создатель доски — сразу, автор задачи — при
> настройке доски `subscriptions.autoSubscribeCreator`. Ручки: `GET /api/boards/subscriptions`
> («мои подписки»), `PUT /api/boards/:id/subscription`, `GET/POST /api/boards/:id/subscribers`,
> `DELETE /api/boards/:id/subscribers/:userId`.

| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | `/api/boards/assignees` | Справочник исполнителей задач (активные пользователи) |
| GET/POST | `/api/boards/folders` | Папки досок / создать папку |
| GET/PUT/DELETE | `/api/boards/folders/:id` | Папка по ID |
| PUT | `/api/boards/folders/order` | Порядок папок (`special`) |
| GET | `/api/boards/folders/:id/boards` | Доски папки |
| GET/POST | `/api/boards` | Все доски (`?folderId=`) / создать доску |
| GET/PUT/DELETE | `/api/boards/:id` | Доска по ID |
| GET | `/api/boards/:id/snapshot` | Агрегат канбана: доска + колонки + задачи с подзадачами |
| GET/POST | `/api/boards/:id/columns` | Колонки доски / создать колонку |
| PUT/DELETE | `/api/boards/:id/columns/:columnId` | Изменить / удалить колонку (с задачами — 409) |
| PUT | `/api/boards/:id/columns/order` | Порядок колонок (`special`) |
| GET/POST | `/api/boards/:id/tasks` | Задачи доски / создать задачу |
| PUT | `/api/boards/:id/tasks/order` | Порядок задач и перенос между колонками (`special`) |
| GET/PUT/DELETE | `/api/boards/tasks/:id` | Задача по ID (GET — с подзадачами) |
| GET/POST | `/api/boards/tasks/:id/subtasks` | Подзадачи задачи / создать подзадачу |
| PUT | `/api/boards/tasks/:id/subtasks/order` | Порядок подзадач (`special`) |
| PUT/DELETE | `/api/boards/subtasks/:id` | Изменить (в т.ч. `isCompleted`) / удалить подзадачу |
| GET/POST | `/api/boards/tasks/:id/comments` | Комментарии задачи / добавить комментарий |
| PUT/DELETE | `/api/boards/comments/:id` | Изменить / удалить комментарий (свой или админ) |
| GET | `/api/boards/:id/log` | Журнал изменений доски (фильтры: `entity`, `action`, `actorId`, `taskId`, `from`, `to`, `q`; `limit`/`offset`) |

> 🕘 **Журнал изменений доски** (`boards_log`): кто и когда изменил доску/колонку/задачу/подзадачу/комментарий.
> Пишется сервисом досок (`recordBoardEvent`, `server/services/boards/log.ts`) по факту изменения: пустой
> diff → записи нет; перестановки колонок/подзадач и задач **внутри** колонки — не пишутся (шум).
> `changes` — массив `{ field, from, to }` с уже человекочитаемыми значениями (сборка — `logDiff.ts`),
> в записи хранятся снимки `entity_title`/`actor_name` — журнал читаем после удаления сущностей.
> Контракт и мета — `shared/types/boardLog.ts`, `shared/constants/boardLog.ts`; чистые функции
> группировки по дням и склейки серий — `shared/utils/boardLog.ts`.
> UI: кнопка «Журнал» в шапке доски → `Boards/BoardLogDrawer.vue` (поиск, период, чипы сущностей со
> счётчиками, автор/действие, «только мои», таймлайн по дням со склейкой серий, realtime-обновление),
> плюс секция «История изменений» в модалке задачи (`Boards/TaskLog.vue`).
> Хранение — 180 дней (`BOARD_LOG_RETENTION_DAYS`), чистка — `server/plugins/cleanup.ts`.
### Объекты
| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | `/api/objects` | Список объектов |
| POST | `/api/objects` | Создать объект |
| GET | `/api/objects/:id` | Объект по ID |
| PUT | `/api/objects/:id` | Обновить объект |
| DELETE | `/api/objects/:id` | Удалить объект |

### Контрагенты
| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | `/api/contractors` | Список контрагентов |
| POST | `/api/contractors` | Создать контрагента |
| GET | `/api/contractors/:id` | Контрагент по ID |
| PUT | `/api/contractors/:id` | Обновить контрагента |
| DELETE | `/api/contractors/:id` | Удалить контрагента |

### Финансы
| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | `/api/expenses` | Расходы (постранично: `limit`/`offset`; фильтры `startDate`, `endDate`, `contractorType`, `contractorId`, `expenseType`) |
| POST | `/api/expenses` | Создать расход |
| GET | `/api/comings` | Приходы (постранично: `limit`/`offset`; фильтры `startDate`, `endDate`) |
| POST | `/api/comings` | Создать приход |
| GET | `/api/balance` | Баланс объекта |
| GET | `/api/salary-deductions` | Зарплатные отчисления |

### Другое
| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | `/api/online` | Онлайн-пользователи |
| POST | `/api/send-message` | Отправить сообщение |
| GET | `/api/analytics/*` | Аналитические данные |
| GET | `/api/search-analytics/behavior/*` | Поведение: обзор, пути (Sankey), карта страницы (admin) |
| POST | `/api/telegram` | Telegram webhook |

---

## 🤖 LLM-документация (`/llms.txt`)

Для ИИ-агентов на сайте есть два текстовых документа:

| URL | Что внутри |
|---|---|
| `/llms.txt` | Краткая документация + сводка цен по разделам прайса |
| `/llms-full.txt` | Полная документация + **все 800+ позиций прайса из БД** |

**Как это работает**
- Шаблоны лежат в `server/assets/llms/*.txt` (доступны как `assets:server`).
- Блок между `<!-- PRICE:START -->` и `<!-- PRICE:END -->` собирается из таблиц
  `price_pages → price_categories → price_sub_categories → price_items`
  (`server/utils/llmsPrice.ts`) — вручную цены больше не поддерживаются.
- Роуты: `server/routes/llms.txt.ts`, `server/routes/llms-full.txt.ts`
  (имена **без** `.get.ts`, чтобы работал и `HEAD`).
- Ответ кэшируется в памяти Nitro на 5 минут (+SWR до часа), поэтому правки
  цен в кабинете попадают в файлы без пересборки и деплоя.
- В начале блока агенты видят три даты: «Актуально на» (момент генерации),
  «Сайт собран» (`runtimeConfig.buildTime`, запекается при `nuxt build`),
  «Цены в базе изменены» (`MAX(updated_at)` по таблицам прайса).
- Заголовки ответа: `X-LLMS-Generated`, `X-LLMS-Build`, `X-LLMS-Price-Updated`.

**Обнаружение агентами (llmstxt.org v2)**
- HTML: `<link rel="describedby" href="https://glavprofi.ru/llms.txt">` на всех страницах —
  `app/app.vue` (`useHead` → `link`; `linkTags` приходят из `app/config/meta.config.ts`).
- HTTP: `Link: </llms.txt>; rel="describedby"` в заголовках HTML-ответов —
  `server/plugins/llms-link-header.ts` (хук Nitro `render:response`; ответы API не затрагивает).
- Внутри документов: `/llms.txt` отдаёт `Link: </llms-full.txt>; rel="alternate"`,
  `/llms-full.txt` — `Link: </llms.txt>; rel="describedby"` (`server/utils/llmsHttp.ts`).
- В `robots.txt` и `sitemap.xml` llms-файлы не добавляем: стандартных директив для них
  нет, а sitemap — карта только HTML-страниц.

### 🤖 ARD-каталог (`/.well-known/ard.json`)

Lighthouse 13.5+ (аудит `ard-schema`) и PageSpeed Insights проверяют манифест
ресурсов для ИИ-агентов по спецификации
[ARD (Agentic Resource Discovery)](https://agenticresourcediscovery.org/spec/).
Без файла PSI пишет «Недействительная схема (ai-catalog.json)».

| URL | Что это |
|---|---|
| `/.well-known/ard.json` | актуальный путь по ARD §5.1 |
| `/.well-known/ai-catalog.json` | legacy-путь, который ещё проверяет PSI (тот же документ) |

**Как устроено**
- Содержимое собирает `server/utils/aiCatalog.ts` (единый источник для обоих
  путей), отдают роуты `server/routes/.well-known/*.json.ts` (имена без `.get.ts`,
  чтобы работал `HEAD`).
- В каталоге три записи: `/llms.txt`, `/llms-full.txt` (`text/plain`) и
  `/sitemap.xml` (`application/xml`); у каждой — `urn:air:glavprofi.ru:docs:*`,
  `displayName`, ровно один `url` и 2–5 `representativeQueries`.
- `text/plain` для llms-файлов Lighthouse помечает как «unrecognized media type
  outside `application/*`» → score **0.9 (valid + warning)**, без ошибок. Это
  осознанно: в каталоге должны быть реально полезные агенту файлы, а не только
  `application/xml` sitemap.
- Ответ не зависит от БД, поэтому укладывается в 2-секундный таймаут Lighthouse.

**Обнаружение**
- `/.well-known/ard.json` — обязательный well-known путь по ARD §5.1 (его
  проверяет аудит, если нет явных сигналов).
- HTML: `<link rel="ard" href="https://glavprofi.ru/.well-known/ard.json">` на всех
  страницах — `app/app.vue`.
- HTTP: `Link: <…/.well-known/ard.json>; rel="ard"` — `server/plugins/llms-link-header.ts`.
- ⛔ Директиву `Agentmap:` в `robots.txt` **намеренно не добавляем**: развёрнутая
  в PageSpeed Insights версия Lighthouse пока не знает её и помечает как
  «Unknown directive» → падает аудит «robots.txt is valid». В новейшем Lighthouse
  она уже в safelist, но для ARD-аудита не требуется: хватает `rel="ard"` +
  well-known пути.

**Холодный старт llms-файлов**
Lighthouse скачивает `/llms.txt` с таймаутом **2000 мс**
(`core/gather/fetcher.js` → `fetchResource`). Раньше после деплоя первый запрос
ждал сборку из БД и мог не уложиться. Теперь:
- `server/plugins/llms-warmup.ts` прогревает кэш при старте Nitro (production);
- `getLlmsContentForRequest()` ждёт холодную сборку не дольше
  `COLD_START_BUDGET_MS` (1200 мс) и при превышении отдаёт валидный документ без
  блока цен; сборка с ценами догревается в фоне.

**Проверка**
```bash
# ARD-каталог
curl -s  https://glavprofi.ru/.well-known/ard.json
curl -s  https://glavprofi.ru/.well-known/ai-catalog.json
curl -sI https://glavprofi.ru/.well-known/ard.json      # 200 + application/json
curl -s  https://glavprofi.ru/robots.txt | grep -c Agentmap   # ожидаем 0
curl -sI https://glavprofi.ru/ | grep -i 'rel="ard"'    # Link на HTML-страницах

# llms-документы
curl -s https://glavprofi.ru/llms.txt | head -40
curl -sI https://glavprofi.ru/llms.txt            # X-LLMS-*
curl -sI https://glavprofi.ru/            | grep -i '^link'  # Link на HTML-страницах
curl -sI https://glavprofi.ru/llms.txt    | grep -i '^link'  # Link на самом документе
curl -sI https://glavprofi.ru/llms.txt    | grep -i 'x-llms-generated'  # есть → отдаёт Nitro, а не статика
curl -s "https://glavprofi.ru/llms.txt?refresh=1" # обойти кэш
```

⚠️ Нельзя хранить копии `llms*.txt` в `public/`: public-ассеты отдаёт middleware
Nitro **раньше** серверных роутов, и файл перекрыл бы генерацию из БД.

**Как это отдаётся на проде (nginx)**
- В конфиге nginx (копия — `.devops/nginx/last nginx.txt`; сама папка `.devops` в
  `.gitignore`, поэтому знания ниже живут только здесь) статический regex
  `location ~* \.(png|jpg|…)$` **не содержит `txt`**. Поэтому `/llms.txt` и
  `/llms-full.txt` попадают в `location /` → `try_files $uri $uri/ @fallback` →
  `@fallback` (proxy на `127.0.0.1:3000`) → роут Nitro.
- ⛔ **Не добавляйте `txt` и `md` в regex статики.** Тогда nginx начнёт искать файл
  на диске, и копия `llms.txt`, оставшаяся в `.output/public`, молча перекроет
  генерацию из БД (симптом: в ответе нет `X-LLMS-*`).
- `rsync --delete-after` (`.devops/deploy/deploy.sh`) удаляет старые `public/llms*.txt`
  из `.output/public`, поэтому штатный деплой коллизий не создаёт. При `--skip-build`
  или ручной заливке — проверьте, что файлов там нет.
- `gzip_types` в nginx уже содержит `text/plain` (+ `gzip_proxied any`) → документы
  отдаются сжатыми. `text/markdown` для `.md`-версий в `gzip_types` уже есть.
- `@fallback` не задаёт собственных `add_header`, поэтому security-заголовки с уровня
  `server` наследуются. Если добавляете локейшены с `add_header` — продублируйте
  `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`.
  На статике (`/_nuxt/`, картинки/шрифты/видео) дублируются два заголовка
  (`X-Content-Type-Options` + `Referrer-Policy`), в `/uploads/` — все четыре
  (там пользовательские файлы любого типа, включая html/svg).
- Признак, что отдаёт именно роут, а не статика: в ответе есть `X-LLMS-Generated`.

### 📄 Markdown-версии страниц (`<url>.md`)

Вторая половина llmstxt.org v2: у значимых страниц есть «чистая» markdown-версия
по тому же URL с расширением `.md`, ссылки на неё — `rel="alternate" type="text/markdown"`
(ровно так сделано в справке Яндекса: `<link rel="alternate" type="text/markdown">`
+ HTTP `Link` с `alternate` и `describedby`).

| Что | Где |
|---|---|
| Движок матчера (статические пути, регэкспы, нормализация) | `shared/constants/llmsMarkdown.ts` |
| Клиентский матчер (списки slug'ов из данных) | `app/utils/llmsMarkdown.ts` |
| Серверный матчер, рендереры и кэш | `server/utils/llmsMarkdown.ts` |
| Отдача `.md` (middleware) | `server/middleware/llms-markdown.ts` |
| HTML `<link rel="alternate">` | `app/app.vue` (только если `.md` существует) |
| HTTP `Link` на HTML-страницах | `server/plugins/llms-link-header.ts` |

**Какие страницы есть сейчас**

- `/index.md` — главная (в спеке URL без имени файла = `index.md`);
- `/remont-pomescheniy.md` и 11 × `/remont-pomescheniy/<slug>.md`;
- 5 × `/vidy-rabot/<slug>.md`;
- 3 × `/prices/<slug>.md` — полный прайс раздела из БД (динамически);
- `/projects.md` и `/projects/<slug>.md` — кейсы из БД (динамически);
- `/contacts.md`, `/requisites-ip.md`;
- `/about.md` — о компании (компактное представление: цифры, направления, виды
  работ, часть кейсов со ссылкой на полное портфолио);
- `/privacy-policy.md`, `/terms-of-service.md` — юридические документы целиком.

У `/partner` markdown-версии намеренно нет: запрос `/partner.md` → 404.

**Откуда берётся контент** (никакой конвертации HTML → markdown):

- цены — `loadPriceData()` (та же выборка, что для `/llms.txt`);
- страницы типов помещений — `pageTypes/data/premisesCatalog.ts` +
  `pageTypes/data/premisesSeo.ts` (title/description/FAQ; раньше лежали прямо в
  `<script setup>` 11 страниц — сервер до них добраться не мог);
- страницы видов работ — `workTypes/data/pages/*.ts` (те же данные, что рендерит UI);
- проекты — таблицы `portfolio_cases` / `portfolio_case_works`;
- реквизиты — `shared/constants/company.ts`;
- юридические страницы — `app/components/pages/public/legal/data/*.ts`
  (те же данные рендерит HTML-страница, поэтому тексты не расходятся);
- `/about.md` — из `COMPANY`, `PREMISES_CATALOG`, `WORK_TYPES`, кейсов из БД и
  общих блоков рендерера: это компактное представление страницы, а не дословный
  перенос текстов визуальных блоков `about/blocks/*`.

**Заголовки `.md`-ответа**

```
Content-Type: text/markdown; charset=utf-8
Cache-Control: public, max-age=300, stale-while-revalidate=3600
X-Robots-Tag: noindex, follow
X-LLMS-Generated: <ISO>
Link: <https://glavprofi.ru/page>; rel="canonical", <https://glavprofi.ru/llms.txt>; rel="describedby"
```

`rel="canonical"` + `noindex` обязательны: канонической остаётся HTML-страница,
иначе `.md` начнёт индексироваться как дубль.

**404 для `.md`** формирует само middleware, а не error-handler Nitro: тот в проде
всегда отдаёт `application/json`, а в dev выбирает JSON или HTML `youch` по
заголовку `Accept`. Ответ одинаков в dev и в проде и не зависит от `Accept`:

```
404
Content-Type: text/plain; charset=utf-8
Cache-Control: no-store
X-Robots-Tag: noindex
Link: <https://glavprofi.ru/llms.txt>; rel="describedby"

Markdown-версия недоступна: /partner.md
Индекс документации: https://glavprofi.ru/llms.txt
```

**Как добавить новую `.md`-страницу**: реестра путей больше нет — списки slug'ов
собираются из данных (`app/utils/llmsMarkdown.ts` на клиенте, тот же расчёт в
`server/utils/llmsMarkdown.ts` на сервере), поэтому обычно достаточно самих данных:

- **новый тип помещения** — карточка в `pageTypes/data/premisesCatalog.ts`
  с `isReady: true` + SEO-запись в `pageTypes/data/premisesSeo.ts` →
  `/remont-pomescheniy/<slug>.md` и `rel="alternate"` появляются сами;
- **новый вид работ** — slug в `WORK_TYPES` (`pageTypes/data/workTypesByCategory.ts`)
  + data-модуль в карту `WORK_TYPE_PAGES` (`server/utils/llmsMarkdown.ts`).
  Если модуль забыть, Nitro при старте напишет `console.warn`;
- **новый прайс или кейс** — только запись в БД: `/prices/<slug>.md` и
  `/projects/<slug>.md` матчатся регэкспом;
- **принципиально новая страница** (свой рендер в `renderBody()`) — путь в
  `LLMS_MD_STATIC_PATHS` (`shared/constants/llmsMarkdown.ts`), иначе `<link>`
  и HTTP `Link` её не увидят.

`console.warn` при старте Nitro предупредит и об обратном рассинхроне: готовый тип
помещения без записи в `premisesSeo.ts`.

⚠️ nginx: `md` **нельзя** добавлять в regex статики (см. раздел про nginx выше) —
иначе файлы пойдут мимо Nitro. `text/markdown` в `gzip_types` уже покрыт
(`text/plain` + `text/markdown`).

### 🏢 JSON-LD организации (адресный сниппет Яндекса)

Узел организации теперь **один на весь сайт** — `app/utils/organizationSchema.ts`
(`buildOrganizationSchema`), данные — `shared/constants/company.ts`.

Было (и почему это ломалось):
- `app.vue` отдавал `Organization` без `streetAddress` и без прямого `telephone`
  (телефон лежал в `contactPoint`, который Яндекс не читает);
- `usePageSeo` / `useWorkTypeSeo` переопределяли тот же `@id=#organization` как
  `LocalBusiness` с другим набором полей — два разных описания одной сущности;
- `app/pages/remont-pomescheniy/index.vue` содержал **чужой телефон**
  `+7-900-123-45-67` и несуществующий `logo.png`.

Стало: `GeneralContractor` с `name`, `legalName`, `url`, `logo`, `image`,
`telephone` (прямое свойство), `email`, `address.streetAddress`,
`openingHours`, `sameAs`, `areaServed`, `priceRange`, `foundingDate`.
Страницы-потребители ссылаются на него через `{ '@id': organizationId(url) }`.

Что именно читает Яндекс (справка «Адреса и организации»):
- обязательные поля для адресного сниппета — `name`, `url`, `address` (со
  `streetAddress`), `telephone`;
- `openingHours` строкой `"Mo-Fr 09:00-18:00"`; **`openingHoursSpecification`
  Яндекс не поддерживает**;
- `GeneralContractor` входит в список поддерживаемых типов;
- `sameAs` в этой доке не описан — он полезен Google/LLM, но не для сниппета;
- сниппет показывается, только если сайт в топ-30, и учитывает карточку
  Яндекс Бизнеса (телефон/адрес меняются через неё).

### 🖼️ Картинки для OG и логотип

`scripts/generate-brand-images.mjs` собирает из существующих фото:
`public/og-<slug>.jpg` (11 страниц типов помещений, 1200×630),
`public/og-default.jpg` и `public/logo.png` (512×512).
Нужны, потому что `og-ofisy.jpg`, `logo.png` и др. были прописаны в коде,
но физически отсутствовали (404).

Запуск (повторный безопасен): `node scripts/generate-brand-images.mjs`.

### 🧾 Реквизиты в llms-документах

Реквизиты ИП (ИНН, ОГРНИП, юр. адрес, банк, БИК, счета, ОКВЭД, ЭДО) — единый блок из
`shared/constants/company.ts` (`requisitesBlock()`). В шаблонах
`server/assets/llms/*.txt` вместо него стоят маркеры:

- `<!-- REQUISITES -->` — блок реквизитов;
- `<!-- PREMISES -->` — цены «от … ₽/м²» по типам помещений
  (из `premisesCatalog.priceFrom`; раньше были вписаны руками и устарели:
  «Офисы от 8 500 ₽/м²» при актуальных 11 000 ₽/м²).

Подстановка — `composeDocument()` в `server/utils/llmsContent.ts`.
При переходе ИП → ООО менять нужно два места: этот файл и страницу
`/requisites-ip` (`app/components/pages/public/requisites/ip.vue`).

---

## 🗄️ База данных

### Основные таблицы (30+)

#### Пользователи и доступ
- `users` — пользователи системы (admin, manager, foreman, master, worker)
- `user_sessions` — сессии для отслеживания онлайн-статуса
- `roles_permissions` — роли и права доступа

#### Объекты и проекты
- `objects` — строительные объекты
- `object_contracts` — договоры по объектам
- `object_phases` — этапы объектов

#### Доски задач (Kanban)
- `board_folders` — папки досок (категории `objects` / `general`)
- `boards` — доски (`folder_id`, `object_id` — привязка к объекту)
- `board_columns` — колонки доски (`kind`: `todo` / `doing` / `done`)
- `boards_tasks` — задачи (`column_id` — положение на доске, приоритет, исполнитель, срок, `completed_date`)
- `boards_subtasks` — подзадачи (плоские, без `parent_id`)
- `boards_comments` — комментарии
- `boards_log` — журнал изменений доски (миграция `0057`): сущность + действие + автор (снимки имён) +
  `changes` (JSON-массив `{ field, from, to }` с готовыми подписями). Журнал живёт с доской (CASCADE),
  переживает удаление задачи (`task_id` → SET NULL); хранение — 180 дней.
- `board_subscribers` — подписчики доски (миграция `0059`): `(board_id, user_id)` уникальны,
  `source` = `manual` (подписался сам / добавлен в настройках доски) | `auto` (создатель доски,
  автор задачи при `subscriptions.autoSubscribeCreator`). Живёт с доской и пользователем (CASCADE).
- `board_task_subscribers` — подписчики задачи (миграция `0060`): `(task_id, user_id)` уникальны,
  `source` = `manual` (колокольчик в карточке задачи) | `auto` (автор комментария). Живёт с задачей
  и пользователем (CASCADE); аудиторию расширяет `taskSubscribersProvider`.

> v2 (миграция `0051`): удалены `boards.type`, `boards_tasks.status`, `parent_id` у подзадач/комментариев
> и таблицы `boards_tags`, `boards_tasks_tags`, `boards_attachments`, `boards_activity_log`.
> Журнал изменений возвращён в миграции `0057` в новом виде (`boards_log`) — с фильтрами и UI.

#### Контрагенты
- `contractors` — контрагенты (мастера, рабочие, прорабы)
- `contractor_objects` — связь контрагентов с объектами

#### Финансы
- `expenses` — расходы
- `income` — доходы
- `salary_deductions` — зарплатные отчисления
- `balances` — балансы объектов

#### Материалы
- `materials` — материалы
- `material_usage` — использование материалов

#### Работы и цены
- `works` — виды работ
- `prices` — расценки
- `work_categories` — категории работ

#### Портфолио
- `portfolio` — выполненные проекты
- `portfolio_images` — изображения проектов

#### Уведомления
- `user_notifications` — центр уведомлений кабинета (колокольчик в сайдбаре + `/cabinet/notifications`):
  одна строка на получателя, категории `leads` / `boards` / `system`, состояние «прочитано» (`read_at`),
  снимок события в `payload` и мягкая ссылка на визит (`source_type` + `source_id`).
  Заявки с сайта создаются сервером в `/api/send-message` (получатели — пользователи с правом `leads:view`,
  строка «Заявки с сайта» в матрице доступа `/cabinet/settings/permissions`; по умолчанию право у роли `admin`);
  сырые события аналитики остаются в `site_visitor_events` и с уведомлениями не смешиваются.
  `dedupe_key` — идемпотентность (ретрай не создаст дубль), `coalesce_key` (`board:task:<id>:<type>`) —
  анти-спам склейка: повтор события того же типа по той же задаче в окне 2 минуты обновляет существующее
  непрочитанное (`payload.count += 1`), а не создаёт новое.
  API: `/api/notifications` (лента, `unread-count`, `[id]/read`, `read-all`), socket-событие `notification:new`.
- `user_notification_prefs` — настройки уведомлений пользователя: `(user_id, scope, category, type) → enabled`,
  где `scope` = `global` | `board:<id>` | `task:<id>`, `type` = конкретный тип или `'*'` (вся категория).
  Разрешение конфликтов: задача > доска > глобально, точный тип > `'*'` (`shared/utils/notificationPrefs.ts`).
  Выключенный тип не создаётся вовсе (ни в ленте, ни в счётчике). UI — карточка «Уведомления кабинета»
  в `/cabinet/settings/personal`; API — `GET/PUT /api/notifications/prefs` (только свои настройки).
  `scope: 'board:<id>'` переключается в карточке «Подписки на доски», `scope: 'task:<id>'` — в карточке
  «Подписки на задачи» (тонкая настройка типов по конкретной доске/задаче, `resolveNotificationPreference`
  на клиенте — та же логика, что на сервере).
- Уведомления категории «Доски» (`server/services/notifications/board/`): 6 типов — `board.task_assigned`
  (назначение), `board.task_commented` (новый комментарий), `board.task_completed` / `board.task_returned`
  (завершение / возврат в работу), `board.task_due_changed` (смена срока), `board.task_deleted` (удаление).
  Переносы между обычными колонками уведомлениями НЕ шлём (только журнал).
  Гейт — настройки доски «Уведомления по доске» (`boards.settings.notifications.*`): выключенный тумблер
  запрещает событие этого типа для всех (`isBoardNotificationEnabled` в `notifyBoardEvent`, маппинг
  `BOARD_NOTIFICATION_SETTING_BY_TYPE`: `onAssign`, `onComment`, `onDueChange`, `onComplete` — завершение и
  возврат, `onDelete`). `board.task_deleted` по умолчанию ВЫКЛЮЧЕН (`onDelete: false`), включается в
  настройках доски. Аудитория — исполнители + автор задачи + подписчики задачи + подписчики доски
  (`BOARD_AUDIENCE_PROVIDERS` в `board/audience.ts`: `taskAssigneesProvider`, `taskCreatorProvider`,
  `taskSubscribersProvider`, `boardSubscribersProvider`), минус автор события, фильтр «активен + право
  `boards:view`». Подписчикам (доски и задачи) НЕ шлём адресное `board.task_assigned` и шумное
  `board.task_deleted` (`shouldNotifyBoardSubscribers` / `shouldNotifyTaskSubscribers`); подписчикам доски
  дополнительный гейт — настройка доски `subscriptions.notifySubscribers`.
  Подписка (членство) — таблицы `board_subscribers` и `board_task_subscribers` (`server/services/boards/subscribers.ts`,
  `taskSubscribers.ts`; API: `PUT /api/boards/:id/subscription`, `/api/boards/subscriptions`,
  `PUT /api/boards/tasks/:id/subscription`, `/api/boards/tasks/subscriptions`, списки подписчиков —
  `GET/POST/DELETE .../subscribers`; колокольчики в шапке доски и карточке задачи, карточки в личных
  настройках), тонкая настройка типов — `user_notification_prefs` (`board:<id>` / `task:<id>`).
  Ссылка ведёт на задачу: `/cabinet/boards?folder=<id>&board=<id>&task=<id>` (страница открывает модалку задачи
  по `?task=`). Доставка — через каналы (`server/services/notifications/channels/`: сейчас `socket`,
  задел на `email`/`push`).

#### Посетители сайта и поведение (собственный трекер, без Вебвизора)
- `site_visitors`, `site_visitor_sessions`, `site_visitor_pageviews`, `site_visitor_events` — визиты, просмотры и события
  (включая `form_field_focus` / `form_field_error`, `rage_click` / `dead_click`)
- `site_click_daily`, `site_click_target_daily` — тепловая карта кликов (сетка 5%) и цели кликов по дням
- `site_page_landmarks` — секции-ориентиры страниц (карта скролла)
- `site_client_errors_daily` — ошибки клиента (`window.onerror` / `unhandledrejection`) по fingerprint

> UX-сбор включается флагами `NUXT_PUBLIC_VISITOR_UX_TRACKING` / `NUXT_PUBLIC_VISITOR_ERROR_TRACKING`
> (см. `.env.example`), интерфейс — `/cabinet/analytics` → вкладка «Поведение» (только admin).

---

## 🔐 Ролевая модель

| Роль | Описание | Права |
|------|----------|-------|
| **Admin** | Полный доступ | Все права системы + финансы компании |
| **Manager** | Управление объектами | Объекты, задачи, финансы, контрагенты |
| **Foreman** | Прораб | Подневка (ставки и суммы), свои задачи; финансы компании — нет |
| **Master** | Мастер | Свои задачи, отчетность, свои суммы (self-эндпоинты) |
| **Worker** | Рабочий | Просмотр задач, отметка выполнения, свои суммы |
| **Partner** | Партнёр (риелтор/дизайнер) | Только личный кабинет партнёра |

### 💰 Финансовый контур (защита от ошибочно выданных прав)

Доступ к финансам компании — **отдельная ось прав**, не зависящая от матрицы
прав страниц. Ошибочно выданное `objects.view` / `materials.view` /
`contractors.view` денег не открывает.

- **Кто видит финансы:** только роли из `FINANCE_ROLES` — `admin`, `manager`
  (`shared/constants/finance.ts`). Fail-closed: неизвестная роль → финансов нет.
- **Резолвер:** `server/utils/financeAccess.ts` (`resolveFinanceAccess`,
  `hasFinanceAccess`, `financeGuard(page, action)`).
- **Чисто финансовые эндпоинты** (смета, баланс, операции, счета, акты,
  договор, договорённости, выплаты партнёрам, балансы контрагентов, оплата
  работ) закрыты `financeGuard`: нужно И право на действие, И финансовая роль
  (`server/middleware/auth.ts`).
- **Смешанные эндпоинты** (список/карточка объекта, материалы, работы,
  контрагенты) отдают нефинансовые данные, а денежные поля **вырезаются**
  санитайзером `server/utils/financeGuard.ts` + флаг `financeHidden: true`
  (поля удаляются, а не обнуляются).
- **Клиент** (`app/composables/useFinanceAccess.ts`) лишь не рисует блоки,
  которые сервер всё равно не отдаст.
- **«Свои» финансы** — только через self-эндпоинты: `/api/contractors/me/*`,
  `/api/works/agreements/mine`, `/api/partner/me` (ID берётся из сессии).
- **Исключение по продукту — «Подневка»:** прораб видит ставки и суммы
  (`/api/works/daily-work/*` требуют права страницы `daily-work`, финансовым
  контуром не закрыты). Создание/удаление подённых записей через
  `/api/works` ограничено признаком `workSource = 'daily'` и `paid = false`.
- **Задел:** `FinanceAccess.objectIds` — точечные гранты по объектам
  (например, отдельному прорабу); сейчас всегда пустой.

Проверки: `npm run test` (vitest) — маршрутизация прав, резолвер финансов,
санитайзер ответов (`tests/`).

---

## 🔔 WebSocket и Real-time

Система использует **Socket.IO** для real-time обновлений:

### Трекинг активности (activity / AFK)

Трекинг **глобальный** — работает на всех маршрутах (публичные страницы + кабинет):

- композабл `app/composables/useActivityTracker.ts` монтируется один раз в корневом
  компоненте `app/app.vue` (`if (process.client) useActivityTracker()`), а не в layout кабинета;
- сессию поднимает сокет на любой странице при наличии cookie `auth_token`
  (`app/plugins/socket.client.ts` → `server/socket/handlers/user.ts`);
- трекер стартует по «живой сессии» (`socketStore.isConnected` + cookie `session_id`
  из `session:initialized`) и останавливается при её потере, отправляя `activity`
  со `status: 'offline'`;
- AFK определяется после 5 минут бездействия; `last_activity` в `user_sessions`
  обновляется heartbeat'ом не чаще 1 раза в минуту (троттлинг).

### События клиента → сервер
- `join` / `leave` — подписка/отписка от комнаты `board:{id}` (с ACL-проверкой на `join`)
- `object:subscribe` / `object:unsubscribe` — подписка/отписка на комнаты объекта
  `object:{id}` и его организации `object-group:{id}` (ACL: `objects.view`;
  см. `server/socket/handlers/objects.ts`)
- `objects:subscribe` / `objects:unsubscribe` — подписка на комнату `objects:list`
  (страница списка объектов `/cabinet/objects`)
- `activity` — активность пользователя (`online`/`afk`/`offline`, троттлинг 1 минута)
- `activity:resume` / `activity:afk` — возврат из AFK / уход в AFK (сразу broadcast)
- `tab:register` — регистрация вкладки (мультивкладочность)
- `tab:navigate` — навигация вкладки (обновляет `current_path` сессии)
- `permissions:check` — запрос переиндексации кэша прав (опциональный «ручной» API)

### События сервера → клиент
- `session:initialized` — сессия создана/восстановлена (приходит `sessionId`)
- `online-users:update` — список онлайна (комната `online:viewers`, право `users:view`)
- `user:status` — смена статуса другого пользователя (online/afk/offline)
- `permissions:changed` — права пользователя изменились (комната `user:{id}`)
- `force:disconnect` — принудительное отключение (блокировка/отзыв прав)
- `board:changed` — изменились данные доски (комната `board:{id}`): payload `{ boardId, entity, action }`,
  стратегия «инвалидация → перезапрос» (`shared/types/boards.ts`, `server/socket/handlers/boards.ts`).
  Клиент — `app/composables/boards/useBoardRealtime.ts` (дебаунс + `GET /api/boards/:id/snapshot`), подписка — `join`
  с ACL `boards:view` (`canUserJoinBoard` в `server/socket/utils.ts`)
- `object:changed` — изменились данные объекта/организации (комнаты `object:{id}`,
  `object-group:{id}`, `objects:list`). Рассылается из REST-эндпоинтов через
  `notifyObjectChanged()`; payload — только `{ objectId, objectIds, groupId, entity, action }`
  без денежных данных. Клиент (`app/composables/objects/useObjectRealtime.ts`)
  дебаунсит события и перечитывает GET-эндпоинты — так страница объекта и список
  объектов обновляются у всех пользователей без F5
- `object:subscribed` / `object:unsubscribed`, `objects:subscribed` / `objects:unsubscribed` —
  подтверждения подписок

### Переменные окружения сокета
| Переменная | Назначение | По умолчанию |
|---|---|---|
| `SOCKET_PORT` | Порт отдельного сокет-сервера в dev (`server/socket/dev.ts`) | `3001` |
| `NUXT_PUBLIC_SOCKET_PORT` | Порт для клиента (`runtimeConfig.public.socketPort`) | = `SOCKET_PORT` |
| `NUXT_PUBLIC_SOCKET_URL` | Явный адрес сокет-сервера, если он не на том же origin | пусто |

В dev Socket.IO поднимается отдельным HTTP-процессом на `SOCKET_PORT`; в production —
привязывается к серверу Nitro (`server/socket/prod.ts`), nginx проксирует `/socket.io/`.
Адрес на клиенте вычисляется в `services/socket.service.ts → resolveSocketUrl()`.

### Пример подключения
```typescript
// Сервис-синглтон: services/socket.service.ts (плагин app/plugins/socket.client.ts
// подключает его автоматически при наличии auth_token в cookie)
import { socketService } from 'services/socket.service'

socketService.init()          // создаёт соединение (адрес — из runtimeConfig)
socketService.connect(token)  // переподключает с актуальным JWT

socketService.on('connect', () => console.log('Connected to WebSocket'))
socketService.on('session:initialized', ({ sessionId }) => {
  console.log('sessionId:', sessionId)
})
```

---

## 📱 Telegram-интеграция

### Возможности
- Уведомления о новых задачах
- Уведомления об изменениях статусов
- Команды через бота
- Webhook для входящих сообщений

### Настройка
```env
TELEGRAM_BOT_TOKEN=your_bot_token_here
TELEGRAM_WEBHOOK_URL=https://yourdomain.com/api/telegram
```

---

## 🎨 Особенности архитектуры

### ✅ Принципы
- **DRY** (Don't Repeat Yourself) — переиспользование кода
- **TypeScript-first** — полная типизация
- **Modular** — модульная структура
- **Real-time** — WebSocket для мгновенных обновлений
- **SSR** — серверный рендеринг для SEO

### 📦 Компоненты
- Централизованная система компонентов
- Переиспользуемые composables
- Типобезопасные API-клиенты
- Адаптивный дизайн (mobile-first)

### 🔒 Безопасность
- JWT-аутентификация
- Хеширование паролей (bcrypt)
- Ролевой доступ (RBAC)
- Валидация данных
- Защита от CSRF/XSS

---

## 🧪 Скрипты npm

| Команда | Описание |
|---------|----------|
| `npm run dev` | Запуск в режиме разработки |
| `npm run build` | Сборка для продакшена (+ `postbuild` — подготовка Linux-бинарников sharp) |
| `npm run postbuild` | Готовит Linux-сборку sharp в `.output` (вызывается автоматически после `build`) |
| `npm run start` | Запуск продакшен-сборки |
| `npm run generate` | Генерация статического сайта |
| `npm run preview` | Предпросмотр сборки |
| `npm run postinstall` | Подготовка Nuxt после установки |
| `npm run migrate` | Применение миграций БД |
| `npm run migrate:generate` | Генерация миграций |
| `npm run migrate:push` | Push схемы в БД |
| `npm run migrate:all` | Генерация + применение миграций |
| `npm run typecheck` | Проверка типов (`nuxt typecheck` → `vue-tsc --noEmit`) |
| `npm run images:optimize` | Webp-варианты 480/960/1600 px для `public/main/**` и `public/brands/**` + манифест `shared/constants/responsiveImages.json` |
| `npm run perf:baseline` | Замер первой загрузки по боевому сайту → `logs/perf-baseline.md` |
| `npm run perf:local` | То же по локальному серверу `:3000` → `logs/perf-local.md` |
| `npm run perf:lcp` | FCP/LCP в реальном Chromium (CDP): 1,6 Мбит/с, CPU ×4, LCP-элемент и шрифты → `logs/lcp-check.md` |
| `npm run fonts:subset` | Пересборка сабсетов шрифтов (`public/fonts/*-subset/`) → `scripts/subset-fonts.mjs` |

---

## ⚡ Производительность первой загрузки

Замеры (`npm run perf:baseline` по https://glavprofi.ru, размеры сетевые, gzip):

| Страница | JS | CSS | Медиа из разметки |
|---|---|---|---|
| `/` | 194 → **181 КБ** | 8.0 → **4.4 КБ** | 11.0 → **1.7 МБ** |
| `/about` | 195 → **181 КБ** | 8.0 → **5.9 КБ** | 5.0 → **1.2 МБ** |
| `/remont-pomescheniy` | 191 → **177 КБ** | 8.0 → **4.4 КБ** | 1.34 → **0.66 МБ** |

> ⚠️ Методика: в JS/CSS попадают только теги из SSR-HTML (`<script>`, `modulepreload`,
> `stylesheet`) — см. `scripts/perf-baseline.mjs`. Чанки, которые плагины запрашивают уже
> в рантайме через `import()`, в эти цифры **не входят** (до изоляции так грузился
> `@telegram-apps/sdk` — 22.5 КБ gzip на каждой странице).
> HTML главной: 58.4 → 29.9 КБ gzip (`logs/perf-after.md`, сборка до изоляции Telegram —
> на размер HTML это не влияет); в `logs/perf-after-home.md` — 28.1 КБ от другой сборки
> (иные хэши чанков).

### Что сделано

**Медиа (главный вес)**
- `scripts/optimize-public-images.mjs` готовит webp-варианты 480/960/1600 px (162 картинки →
  банк `public/main`/`public/brands` уменьшился в 3–8 раз на кадр, например `banki.webp`
  421 КБ → `banki-960.webp` 50 КБ).
- `app/utils/responsiveImage.ts` → `responsiveImageAttrs(src, { sizes })` собирает
  `srcset`/`width`/`height` для обычного `<img>` (без компонента-обёртки, чтобы не ломать
  scoped-CSS). Подключено на главной, `/remont-pomescheniy`, страницах типов помещений.
- Hero-видео (6.4 МБ) больше не грузится на первой загрузке: `autoplay` убран из разметки,
  источник подставляется после `window.load` + `requestIdleCallback` и только если
  пользователь не просил экономить трафик (`saveData` / 2G-3G / `prefers-reduced-motion`).
  Постер (23 КБ) предзагружается как LCP-кандидат.

**Аналитика (Метрика, GA4)**
- Метрика стартует сразу после гидратации (`app:mounted`) + `requestIdleCallback` и с
  `fetchPriority="low"`, а не после `window.load` (`app/plugins/yandexMetrica.client.js`):
  основной контент уже на экране, main thread свободен, hero-видео стартует позже —
  тег не конкурирует за канал. На `saveData` / 2G-3G поведение прежнее (после `load`),
  `window.load` и потолок 6 с — страховки, чтобы тег не потерялся.
- Внутренние страницы (`/cabinet/**`, `/login`, `/access-denied`) не трекаются: общий список
  путей — `isExcludedPath` в `app/composables/visitor/trackerCore.ts` (тот же, что у GA).
  Если тег догрузился, когда пользователь уже в кабинете, `ym('init')` откладывается до
  первой публичной страницы, а SPA-переходы внутрь кабинета хитов не дают.

**Кэш и TTFB**
- `/**`: `no-store` → `public, max-age=0, must-revalidate` (возвращает bfcache, разрешает
  прокси-кэш). `/cabinet/**`, `/login`, `/api/**` — явный `private, no-store`.
- Опциональный микро-кэш SSR: `NUXT_HTML_SWR=60 npm run build` (по умолчанию выключен,
  см. комментарий в `nuxt.config.ts` и `proxy_cache` в `.devops/nginx/last nginx.txt`).
- nginx: `ssl_session_cache shared:glavprofi_ssl:10m` + `ssl_session_tickets on` (без них каждый
  новый коннект — полный TLS-handshake), security-заголовки продублированы в локациях
  со своим `add_header` (`/_nuxt/`, regex статики, `/uploads/`).
  ⚠️ Имя зоны **не `SSL`**: FastPanel сам объявляет `ssl_session_cache shared:SSL:1m;` в
  `/etc/nginx/conf.d/ssl.conf` (файл генерируется панелью, подключается в `http{}` раньше
  vhost'а), а nginx не даёт переопределить зону тем же именем с другим размером —
  `[emerg] the size 10485760 of shared memory zone "SSL" conflicts with already declared
  size 1048576`. Своё имя зоны = независимый кэш на 10 МиБ, конфиг не ломается даже если
  панель перегенерирует `ssl.conf`.
- `/api/portfolio?slugs=ddx,fora-bank` — главная тянет 2 кейса вместо 12 (5 SQL → 3,
  HTML уменьшился с 58.4 до 29.9 КБ gzip).
- Статику отдаёт сам nginx (`/_nuxt/*`, картинки, `offers/*.html`), **но только если каталоги
  `.output/**` на сервере доступны воркерам (`www-data`) на чтение**. Windows-rsync приносил
  их как `drwxrwx--- glavprofi_ru_usr40` → в логе `[crit] stat() ".../.output/public/" failed
  (13: Permission denied)` и весь JS/CSS шёл через Node.js. Теперь `deploy.sh` передаёт
  `--chmod=D755,F644`; разово для текущего деплоя: `chmod o+x .output && chmod -R o+rX
  .output/public`. ⚠️ В `location /` из-за этого стоит `try_files $uri $uri/index.html
  $uri.html @fallback` (без `$uri/`: `index.html` в `.output/public` нет, и проверка каталога
  увела бы `/` в index-модуль → 403/500).
- nginx, правки из разбора страницы прайса (`.devops/nginx/last nginx.txt`, применяется вручную):
  `text/markdown` добавлен в `gzip_types` — `.md`-версии отдавались БЕЗ сжатия (45.4 КБ вместо
  ~10 КБ, проверено: `Content-Type: text/markdown` без `Content-Encoding`); `location ^~ /_nuxt/`
  переведён на `try_files $uri =404` — с `@fallback` промах по чанку уходил в Node.js и возвращал
  `Content-Type: application/json` вместо JS; добавлены отдельные локации для шрифтов
  (`expires 1y`, имена без хэшей) и `svg` (`gzip on`, тип `image/svg+xml` уже был в `gzip_types`);
  на `/_nuxt/` остался один заголовок `Cache-Control` вместо двух (`expires` + `add_header`).

**Шрифты и LCP текстового заголовка**
- Шрифты **сабсеттились**: `scripts/subset-fonts.mjs` (`npm run fonts:subset`) собирает
  набор символов из исходников проекта + базовые диапазоны (кириллица, латиница, цифры,
  типографика, «₽», «№», «м²») и режет woff2 через harfbuzz (`subset-font` + `wawoff2`).
  Rubik: **64 КБ → 21 КБ** на начертание, Comfortaa: 39 КБ → 14.7 КБ. Полные файлы
  в `public/fonts/**` остаются источниками и не удаляются; результат — в
  `public/fonts/rubik-subset/**` и `public/fonts/comfortaa-subset/**`.
  ⚠️ Имена сабсетов без хэша и кэшируются на год (nginx `location ~* \.woff2$`):
  при изменении набора символов меняйте имена файлов (например, добавьте версию).
- `Rubik-Light.woff2` (вес 300) оказался повреждён — harfbuzz его не читает
  (`hb_subset_or_fail returned zero`). Для 300 взяты готовые сабсеты `@fontsource`
  с `unicode-range`; `Comfortaa-Light` (300) в проекте не используется и из CSS удалён.
- Preload теперь указывает на **сабсеты** `Rubik-400.woff2` / `Rubik-700.woff2`
  (~21 КБ вместо 64 КБ каждый): H1 набран Bold, и до прихода файла браузер рисует
  запасной шрифт. Замер до/после (`npm run perf:lcp`, 1,6 Мбит/с, CPU ×4):
  шрифтов было **297 КБ (5 файлов, последний приходил на 3,95 с)** — стало ~101 КБ
  (5 файлов по ~15–22 КБ, приходят в первую секунду).
- `font-weight: 800` у H1 страницы прайса → `700`: файла 800 нет, браузер всё равно
  брал Bold, но выбор начертания был неявным.
- `* { font-family: Rubik }` → `html, body`: `font-family` и так наследуется, а правило
  на `*` заставляло пересчитывать семейство у всех 5 400+ узлов страницы прайса.

**JS/CSS**
- `@telegram-apps/sdk` (~22.5 КБ gzip) вынесен из entry в отдельный async-чанк. Плагин теперь
  сначала делает дешёвую проверку Telegram **без импорта SDK** (`window.Telegram.WebApp.initData`
  или параметры `tgWebApp*` в hash) и грузит SDK только внутри Mini App, не блокируя
  монтирование (`void initTelegramSdk()`). Раньше `await import()` выполнялся на каждой
  странице и задерживал гидратацию на один RTT у всех посетителей.
  ⚠️ Нюанс: Nuxt добавляет `<link rel="prefetch">` для всех async-чанков entry
  (`vue-bundle-renderer` → `getPrefetchLinks`, опцией это не отключается), поэтому браузер
  может подтянуть чанк SDK в простое. Но он больше не блокирует mount и не исполняется
  вне Telegram. Полностью убрать этот чанк можно только отказавшись от SDK — в плагине уже
  есть разбор `tgWebAppData` из hash как фолбэк.
  🔗 Синхронизация со страницей входа: по завершении инициализации плагин ставит
  `window.__telegramReady` и шлёт событие `telegram:ready`; `app/pages/telegram/index.vue`
  ждёт его (`waitForTelegramReady`, максимум 1.5 с) вместо прежней фиксированной паузы 100 мс —
  иначе на медленной сети страница успевала уйти в фолбэк разбора хеша.
- `socket.io-client` (17.1 КБ gzip) + `buffer` (7.7 КБ gzip) **выведены из рантайм-графа публичных страниц**.
  Статическая цепочка `app.vue → useActivityTracker → stores/socket → socket.service` разорвана:
  стор, трекер активности, плагин и `stores/auth → connectSocket()` грузят сервис через `import()`
  (`loadSocketService` / `getSocketService`), а сам сокет поднимается только при наличии cookie `auth_token`.
  ⚡ Подписки стора навешиваются ЛЕНИВО (`ensureEventHandlers()`) — ровно перед `connect()`, из двух
  точек входа: `app/plugins/socket.client.ts` (токен при загрузке / перелогин / восстановление связи)
  и `stores/auth → connectSocket()` (вход без перезагрузки). Автозапуск подписок при создании стора
  убран намеренно: плагин создаёт стор на КАЖДОЙ странице, и автоинициализация тянула чанк сокета
  сразу после гидратации даже анонимным посетителям.
  Проверено по сборке: `modulepreload` 40 → 38, чанк `socket.service` — только в `dynamicImports`
  entry (не в preload); у анонимного посетителя рантайм-запроса этого чанка нет.
  ⚠️ `<link rel="prefetch">` при этом остаётся: его ставит `vue-bundle-renderer` на ВСЕ async-чанки
  entry (`getPrefetchLinks`; опцией не отключается — тот же нюанс, что у Telegram SDK выше).
  Браузер может скачать чанк в простое (низкий приоритет, после `load`), но он не блокирует mount,
  не исполняется у анонимных и не влияет на LCP/TBT. Полностью убрать ссылку можно только отказавшись
  от `import()` (вернув 24.8 КБ gzip в критический путь) либо вырезав её Nitro-хуком `render:html`.
  Анонимных посетителей сокет не касается и по HTTP: они трекаются через `POST /api/visitors/ping`.
- `buffer` (7.7 КБ gzip) больше не грузится **никому лишнему**: клиентский плагин
  `app/plugins/buffer.client.ts` удалён, полифилл `window.Buffer` ставится в
  `services/socket.service.ts` — а этот модуль загружается только динамически и только
  при реальной необходимости (токен в куке / страницы кабинета). Отдельных запросов это
  не добавляет: `buffer` и так статическая зависимость чанка сокета — его подмешивает
  vite-плагин `buffer-polyfill` в модуль socket.io-client.
- `minisearch` (~21 КБ gzip) выведен из стартового графа страницы прайса: `buildPriceIndex`
  стал асинхронным (`await import('minisearch')`), а компонент строит индекс **при первом
  непустом запросе**. Раньше библиотека попадала в `<link rel=modulepreload>` и
  скачивалась всеми посетителями прайса, конкурируя за канал с preload шрифтов.
  Пока индекс строится, список не фильтруется (иначе на кадр мигало бы «Ничего не
  найдено»), а счётчик результатов скрыт; подкатегории раскрываются уже по готовой выдаче.
  ⚠️ Чанк по-прежнему виден в `<link rel="prefetch">` (тот же `getPrefetchLinks`) —
  это низкий приоритет и только после `load`.
- `yandexMetrica` → `.client.js` (не собирается в серверный бандл).
- `kp.scss` (33 КБ) вынесен из глобальных стилей в `KpPage.vue` — entry-CSS 31.2 → 12.3 КБ (raw).
- `@nuxt/icon`: **`mode: 'svg'`** — в `@nuxt/icon` 2.x дефолт `'css'`, и в нём SSR отдавал
  пустые `<span class="iconify i-mdi:…">` без SVG и без правил `.iconify` в CSS: на
  `/prices/otdelochnye-raboty` это 456 невидимых иконок, которые проявлялись только после
  загрузки клиентского бандла (визуальный скачок). В svg-режиме компонент делает
  `onServerPrefetch`, и иконки приходят в HTML инлайном (≈450 Б на иконку; повторы —
  шевроны аккордеонов, иконки кнопок «копировать» — gzip сжимает почти в ноль).
- `@nuxt/icon`: `clientBundle.scan` — клиентский бандл иконок стал реальным (167 КБ вместо
  пустого `init() {}`), запросов к `api.iconify.design` в рантайме нет. `serverBundle.collections`
  ограничил набор 8 коллекциями из 11 установленных, но иконки всё ещё занимают **29 МБ**
  из 66.5 МБ серверного бандла (без source maps); крупнейший чанк — 12.1 МБ.
- Шапка рендерится на сервере (было: пустой `<div>` до гидрации → CLS и отсутствие
  навигации в HTML); preload добавлен для `Rubik-Bold`, которым набран H1.
- Проверено по сборке: на публичных страницах грузятся только `entry.css` (3.0 КБ gzip) и
  стили компонентов (ContactForm 0.8 + forms 0.7); `cabinet.*.css` в HTML публичных страниц
  не попадает.

**Размер `.output`**
- `server` — 74.2 МБ (66.5 МБ без source maps), из них иконки 29 МБ.
- `public` — 139.6 МБ, в том числе webp-банк 39.7 МБ (457 файлов).

### Что осталось за кадром
- Hero-видео на мобильных: `MOBILE_VIDEO_SRC` не задан, поэтому телефон после `load` + idle
  скачивает тот же `main-pk.mp4` (6.4 МБ). Ограничитель — только `saveData` / 2G-3G.
  Нужен отдельный файл ~1 МБ (720p) — тогда прописать путь в `MOBILE_VIDEO_SRC`
  (`app/components/pages/public/homePage/index.vue`).
- Шрифты теперь сабсеттятся (см. «Шрифты и LCP текстового заголовка»), но остаётся
  запас по набору символов: если понадобится ещё меньше — можно урезать Latin-1
  диапазон в `scripts/subset-fonts.mjs` (сейчас из него берутся только реально
  используемые символы + базовые «₽/№/м²/тире/кавычки»).
- Чанки `socket.service` и `minisearch` остаются в `<link rel="prefetch">`: рендерер ставит
  prefetch на все async-чанки entry. В рантайме они не блокируют ни mount, ни LCP, но в простое
  браузер может их скачать. Убрать совсем — вырезать ссылки в Nitro-хуке `render:html`
  (имя файла запоминать на `build:manifest`): ~40 строк обвязки, хрупко к смене хэшей.

- **Иконки в разметке прайса.** Было (замер на проде, `/prices/otdelochnye-raboty`): 457 инлайн-`<svg>` —
  370 кнопок «копировать» (`solar:copy-linear`, 739 Б каждая), 67 шевронов подкатегорий
  (`mdi:chevron-right`, 337 Б) и 20 прочих. Это 298 КБ из 742 КБ **несжатого** HTML (40 %)
  и +1655 DOM-узлов (по 4 узла на строку). Оценка «≈450 Б на иконку» в прежней версии этого
  пункта считала только тело иконки — обёртка `<svg xmlns=… aria-hidden=… viewBox=… data-v-…>`
  добавляет ещё ~235 Б.
  Сделано: кнопки «копировать» переведены на общий SVG-спрайт — `app/components/pages/public/prices/ui/PriceIconsSprite.vue`
  (два `<symbol>` 1:1 из `@iconify-json/solar`: `copy-linear` и `copy-bold-duotone`) + `<use href="#gp-i-copy">`
  в строке. Спрайт рендерится ОДИН раз на страницу (в `prices/index.vue`, вне `:key="activeCategory"`).
  Результат: строка — 739 → 114 Б, HTML — 742 → 517 КБ (−225 КБ, −30 %), `<svg>`-элементов — 457 → 88,
  gzip — 67.7 → 63.9 КБ. `<use>` — ссылка на символ в том же документе, поэтому работает и без JS,
  а цвет/hover наследуются через `currentColor` внутри символов (кнопка не «пустая» до гидратации,
  в отличие от `icon.mode: 'css'`).
  ⚠️ Новую иконку для строк прайса добавляйте `<symbol>`-ом в `PriceIconsSprite.vue`, а не возвращайте
  `<Icon>` в шаблон строки: весь смысл спрайта — в отсутствии копий.
  Осталось: 67 шевронов подкатегорий (`PriceSubcategory.vue`, 337 Б × 67 ≈ 22 КБ) — тот же приём.
- **Клиентский бандл `@nuxt/icon`** (`clientBundle.scan: true`): 8 коллекций, 475 иконок — 180 КБ raw /
  57 КБ gzip, и этот чанк стоит в `<link rel="modulepreload">` на КАЖДОЙ странице, включая главную
  (проверено на проде). По сети это дороже инлайн-SVG в HTML; ревизия `clientBundle`/`sizeLimitKb` —
  отдельная задача (риск: иконки, отрендеренные только на клиенте, начнут тянуться через
  `/api/_nuxt_icon` отдельными запросами).
- Иконки на сервере: 8 коллекций, 29 МБ. Ревизия реально используемых коллекций может снять
  до ~10 МБ (память процесса и вес деплоя), на клиента не влияет.

---

## 🚢 Деплой и зависимости

Сборка выполняется на Windows-машине, на сервер уезжает только `.output/`
(`./deploy.sh` → `npm run build` + rsync + `pm2 reload`). Сервер сборку не тянет.

- **`.output` самодостаточен.** После `nuxt build` автоматически выполняется
  `postbuild` → `scripts/prepare-sharp-linux.mjs`: докачивает Linux-сборку sharp
  (`npm --os=linux --cpu=x64 --libc=glibc`), кладёт `@img/sharp-linux-x64` и
  `@img/sharp-libvips-linux-x64` в `.output/server/node_modules/@img` и удаляет
  win32-бинарники (`sharp-win32-x64` — это 19 МБ DLL, на Linux они не нужны).
  Без этого sharp на сервере не загружается и загрузка фото в портфолио падает.
  Путь к нативному биндингу не хардкодится: с sharp 0.35 файл называется
  `lib/sharp-linux-x64-<version>.node` и грузится через `index.cjs`, поэтому скрипт
  берёт точку входа из `exports["./sharp.node"]` в `package.json` пакета
  (с 0.34 там был `lib/sharp-linux-x64.node`). Скрипт падает на сборке, если
  биндинг или `libvips` — не настоящий ELF.
- **`node_modules` внутри `.output/server` синхронизируется rsync'ом** — не
  исключайте его из деплоя. Иначе на сервере остаётся устаревшая копия зависимостей
  (в разное время это давало расхождение `vue`/`zod`/`mysql2`/`socket.io` и
  отсутствующие `busboy`, `minisearch`, `uqr`).
- **Smoke-check после перезапуска.** `deploy.sh` прогоняет
  `scripts/post-deploy-check.mjs` (sharp с реальной генерацией JPEG, busboy,
  drizzle-orm/mysql2, minisearch) и завершается с ошибкой, если зависимости
  не загружаются — вместо тихих 500 в проде.
- **Мягкое обновление для открытых вкладок.** Раньше `rsync --delete-after`
  сразу сносил старые `_nuxt/*.js` и `server/chunks/*`: у кого вкладка была
  открыта со старым HTML/SPA, ленивый чанк отдавал 404 (ломался роутер), а
  старый процесс в окне rsync → `pm2 reload` мог не найти свой серверный чанк.
  Теперь:
  - rsync **не удаляет выбывшие чанки** (`--filter='P /public/_nuxt/***'`,
    `--filter='P /server/chunks/***'`); остальное удаляется как раньше, в т.ч.
    устаревшие `public/llms*.txt` (см. выше);
  - `scripts/prune-old-chunks.mjs` (шаг 5 в `deploy.sh`) удаляет файл только
    когда он выбыл из сборки и отлежал grace-срок: `ASSET_GRACE_DAYS=7` для
    `_nuxt`, `SERVER_CHUNKS_GRACE_HOURS=12` для `server/chunks` (константы в
    шапке `deploy.sh`). Маркер «когда файл выбыл» —
    `.deploy-obsolete-chunks.json` в корне проекта на сервере (вне `.output`,
    чтобы `--delete-after` его не сносил). `find -mtime` для этого не годится:
    неизменившийся чанк rsync не перезаписывает и mtime остаётся старым;
  - `GET /api/version` (`server/api/version.get.ts`, публичный — в
    `PUBLIC_PATHS`) отдаёт `runtimeConfig.buildTime`; клиент
    (`app/plugins/app-update.client.ts`) сверяет его с запечённой
    `runtimeConfig.public.buildVersion` и после деплоя показывает тост «Вышла
    новая версия сайта — Обновить» (опрос раз в 3 мин у видимой вкладки,
    `visibilitychange`/`online` и сразу после переподключения сокета — т.е.
    через секунды после `pm2 reload`; `--skip-build` версию не меняет);
  - ошибки загрузки чанков (`vite:preloadError`, `router.onError`) дают одну
    перезагрузку на свежий билд с анти-циклом (`app/utils/appUpdate.ts`) —
    вместо белого экрана;
  - `ecosystem.config.cjs`: `kill_timeout: 10000` — Nitro node-server по
    SIGINT/SIGTERM дренирует активные запросы (внутренний лимит 30 с), а не
    обрывается на 1600 мс (дефолт PM2). Применяется только после пересоздания
    процесса:
    `pm2 delete glavprofi-app && pm2 start ecosystem.config.cjs --update-env && pm2 save`
    (`deploy.sh` синхронизирует только `.output/`).
  - Что остаётся: окно ~1–3 с, когда приложение перезапускается (возможен 502
    на запрос именно в этот момент), и краткий сброс online-статусов
    (`resetAllSessions()` при старте). Zero-downtime (cluster/blue-green)
    требует Redis-adapter для Socket.IO и дедупликации cron-плагинов —
    отдельная задача.
- Корневой `node_modules` на сервере рантайму больше не нужен (нужен только для
  ручного запуска `drizzle-kit`/скриптов).
- **Версия Node — 24.24.0 локально и на проде** (`.nvmrc`). На сервере её держит nvm,
  а PM2 запоминает путь к интерпретатору в своём дампе. После `nvm install`/`nvm use`
  процесс нужно пересоздать, иначе он останется на старом Node:
  ```bash
  pm2 delete glavprofi-app && pm2 start ecosystem.config.cjs --update-env && pm2 save
  ```
- **TypeScript зафиксирован на `~6.0.3` — не обновляйте до 7.x.** 6.0.3 — последняя
  версия на JS-кодбазе и верхняя граница, которую поддерживает Volar
  (`@volar/language-service` объявляет peer `typescript: <7`), поэтому `vue-tsc` и
  `npm run typecheck` работают. TypeScript 7 (нативный порт на Go) не отдаёт
  классический JS-API — `exports["."]` в пакете указывает на `lib/version.cjs`,
  API доступен только как `typescript/unstable/*`, — на нём vue-tsc/Volar падают.
  Сама сборка, `tsx` и `drizzle-kit` от версии TypeScript не зависят
  (транспиляция идёт через esbuild/oxc), так что апгрейд влияет только на
  проверку типов в IDE и `npm run typecheck`.
- **Nuxt 4.7: DevTools ставится отдельно.** С 4.7 `@nuxt/devtools` больше не
  приходит вместе с Nuxt, поэтому он добавлен в `devDependencies` (`^4.3.0`) —
  без него `devtools: { enabled: true }` в `nuxt.config.ts` смысла не имеет.
  ⚠️ **`@vue/devtools-core` и `@vue/devtools-kit` нельзя держать в
  `vite.optimizeDeps.include`.** Ядра (`-core`) в devtools 4.x нет вовсе (иначе
  Nuxt пишет `NUXT_B7002` «entries could not be resolved»), а kit используется
  версии `9.0.0-rc` (nested в `vite-plugin-vue-devtools`) и экспортирует
  `connectDevtoolsIframeClient`. Если оставить `@vue/devtools-kit` в `include`,
  Vite пре-бандлит kit из КОРНЯ (`8.2.1` от `@vue/devtools-api`, который тянут
  pinia/vue-router) **для всех импортёров**, и в браузере падает клиентский entry:
  `doesn't provide an export named: 'connectDevtoolsIframeClient'` —
  страница отдаёт HTML, но не догидрируется (выглядит как «не догрузилась»).
  После правки конфига обязательно перезапустить dev и почистить
  `node_modules/.cache/vite` (иначе старый пре-бандл подхватится из кэша).
  Сообщение Vite «`css.devSourcemap` is deprecated» — из
  `@nuxt/vite-builder` 4.7.1, лечится только в апстриме.
  ⚠️ **devtools 4.x — другая архитектура.** Панель теперь = группа «Nuxt» внутри
  Vite DevTools (`@vitejs/devtools` + `@devframes/hub` + `vite-plugin-vue-devtools`
  9.0.0-rc), а не отдельное приложение v3. Точки входа хаба (проверено на живом
  dev, Nuxt 4.7.1 + devtools 4.3.0):
  • `/__devtools/` — UI хаба (devframes viewer), 200;
  • `/__devtools/embedded.js` — бутстрап, который приложение вешает на страницу
    (по нему работает Shift + Alt + D), 200;
  • `/__devtools/__connection.json` — мета RPC
    (`{"backend":"websocket","websocket":{"port":9777,"path":"__ws"}}`);
  • `/__nuxt_devtools__/client/` — iframe-клиент Nuxt DevTools (свои относительные
    ассеты) и `…/client/__connection.json` — та же мета под базой фрейма;
  • `/_nuxt/__devtools__/` — SPA Vue DevTools (RC), смонтирована под dev-base Vite
    (`/_nuxt/`), поэтому путь идёт с этим префиксом.
  ⚠️ **Главная причина «открываешь раздел — там куча ошибок»: RPC-сокет хаба
  (порт 9777) слушал только loopback.** Мета отдаёт `{"port":9777}`, браузер строит
  `ws://<host>:9777/__ws`, и при открытии стенда по LAN-IP
  (`192.168.x.x:3000`) сокет отбивался (`refused`) — панель открывалась, но
  КАЖДЫЙ запрос данных падал. Host для sidecar `@vitejs/devtools` берёт из
  `viteDevServer.config.server.host`, поэтому он задан `0.0.0.0`: sidecar слушает
  `0.0.0.0:9777`, и DevTools работает и по `localhost`, и по LAN-IP.
  ⚠️ В Nuxt 4.6+ `vite.server.host` исключён из типов `NuxtConfig`
  (`server?: Omit<ServerOptions, 'host' | 'port'>`; `npm run typecheck` падал с
  TS2353 на литерале `vite: { server: { host } }`): host/port дев-сервера
  переехали в top-level `devServer.host/port` — в `$development` задано
  `devServer: { host: '0.0.0.0' }` (плюс CLI `--host` в `npm run dev`).
  Значение для Vite оставлено отдельной переменной `devViteServerOptions` с типом
  Vite `ServerOptions`, она передаётся в `vite.server` — excess-property check к
  переменным не применяется, поэтому типы сходятся без `as any`.
  ⚠️ Побочный эффект: пока дев-сервер открыт в сеть, DevTools-RPC тоже доступен из
  сети (а там есть доступ к файлам и терминалу) — не держите это в недоверенной
  сети. Через HTTPS-прокси DevTools всё равно не подключится (апстрим,
  ср. nuxt/devtools#1187) — открывайте по `http://<host>:3000` напрямую.
  Проверка (dev запущен):
  `curl -s -o NUL -w "%{http_code}" http://localhost:3000/__devtools/embedded.js`
  → `200`; WS: `node -e "const w=new WebSocket('ws://localhost:9777/__ws');w.onopen=()=>{console.log('open');process.exit(0)}"`
  (если в `/__devtools/__connection.json` нет `port: 9777` — хаб использует общий
  listener Nuxt и отдельный WS проверять не нужно).
  ℹ️ Отдельные вкладки требуют доп. условий, это не ошибка конфига:
  • *Inspect* — peer `vite-plugin-inspect` (без него показывается лаунчер
  «Install»; поставить: `npm i -D vite-plugin-inspect@^12`);
  • *Code Server* — в 4.x включён по умолчанию и при первом открытии качает бинарь
  code-server → в `nuxt.config.ts` выключен (`codeServer: { enabled: false }`);
  • *Nuxt SEO* (`nuxtseo-devtools-host`) при первом открытии СОБИРАЕТ собственный
  Nuxt-SPA дочерним процессом (до готовности — заглушка). Статус:
  `curl -s http://localhost:3000/__nuxt-seo-devtools/__status` → `{"ready":true,…}`;
  • *Vue DevTools* — это `vite-plugin-vue-devtools` `9.0.0-rc`.
- **`h3` в `devDependencies` — пин ради типов, не рантайма.** Nitro 2.14 работает
  на h3 v1 (копия внутри `@nuxt/nitro-server`), а `@nuxt/devtools` 4.x тянет
  h3 v2 через `@vitejs/devtools`. Без явного `"h3": "^1.15.11"` npm поднимает v2
  в корень `node_modules`, и сгенерированные типы Nuxt смешивают `H3Event` из v2
  с `readBody` из v1 → `npm run typecheck` падает с ~560 ошибками
  `TS18046/TS2339` «Property … on type 'unknown'». Пин держит v1 в корне, v2
  для devtools остаётся nested.
- **`overrides` в `package.json` — security-фиксы без смены API.** Прямые
  зависимости были чистыми, но транзитивные держали 25 уязвимостей
  (1 critical, 10 high). Overrides поднимают их до патченных версий:
  - `ws ^8.23.2`, `terser ^5.51.4`, `cross-spawn ^7.1.1` — патчи в тех же
    мажорах (`socket.io` → `engine.io*`, `@nuxt/devtools` → `execa`);
  - `minimatch ^11.0.12` и `esbuild ^0.28.2` — закрывают цепочки
    `archiver → readdir-glob` (Nitro) и `@esbuild-kit` (drizzle-kit);
  - `tar ^8.1.7` — новый мажор, в 7.x фиксов нет; используется только при
    `nuxt build` (`@vercel/nft` → `@mapbox/node-pre-gyp`), сборка проверена;
  - `valibot 1.4.2` (точный пин) — `@telegram-apps/sdk` и `@nuxtjs/sitemap`
    держат ровно `1.0.0`; 1.4.2 — минимальная версия с обоими фиксами
    (ReDoS в `EMOJI_REGEX`, `record()/flatten()`).
  После overrides `npm audit` — **0 уязвимостей**. Пересматривать при обновлении
  `socket.io`, `@nuxt/devtools`, `drizzle-kit`: когда апстрим поднимет версии сам,
  overrides можно убирать по одному.
- **`compatibilityDate` оставлен `2026-03-13`** после перехода на Nuxt 4.7:
  поднятие включает новые поведения Nitro/h3 «по умолчанию» без явной
  необходимости. Если понадобится новая фича Nitro — поднимать осознанно и
  с прогоном `npm run typecheck` + `npm run build`.

---

## 📸 Скриншоты

### Публичный сайт
- Главная страница с услугами
- Каталог цен с фильтрацией
- Портфолио выполненных работ
- Форма обратной связи

### Админ-панель (CRM)
- Дашборд с аналитикой
- Kanban-доска задач
- Карточка объекта
- Финансовые отчёты
- Список контрагентов

---

## 🤝 Вклад в проект

1. Fork репозитория
2. Создайте ветку (`git checkout -b feature/AmazingFeature`)
3. Закоммитьте изменения (`git commit -m 'Add some AmazingFeature'`)
4. Push в ветку (`git push origin feature/AmazingFeature`)
5. Откройте Pull Request

---

## 📄 Лицензия

Проект является собственностью компании **ГлавПрофи**.
Все права защищены.

---

## 📞 Контакты

- **Сайт**: [glavprofi.ru](https://glavprofi.ru)
- **Email**: info@glavprofi.ru
- **Телефон**: +7 (910) 909-69-47

---

<div align="center">

**ГлавПрофи** — Профессиональный подход к строительству 🏗️

*Сделано с ❤️ на Nuxt + Vue 3 + TypeScript*

</div>
