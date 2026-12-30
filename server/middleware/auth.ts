/**
 * 🛡️ Централизованный middleware для проверки авторизации и прав доступа на сервере
 *
 * Архитектура:
 * - Работает для ВСЕХ запросов к /api/* (кроме PUBLIC_PATHS)
 * - Извлекает JWT из cookie/Authorization header
 * - Находит требование к пути в PROTECTED_PATHS (или пропускает если нет)
 * - Делегирует проверку прав в server/utils/permissions (единый источник логики)
 *
 * Три типа требований:
 * - page:  проверка права на страницу через hasUserPermission()
 * - role:  иерархическая проверка через hasRequiredRoleLevel()
 * - custom: произвольная функция (user) => boolean
 *
 * ⚠️ Защита ТОЛЬКО на сервере. Клиентские v-if — это только UX, не безопасность.
 */

import { defineEventHandler, createError } from 'h3'
import { verifyAuth } from '../utils/auth'

import {
  ROLE_LEVELS,
  hasRequiredRoleLevel,
  type Role
} from 'shared/constants/roles'

import type { PageAction } from 'shared/constants/permissions'

import {
  hasUserPermission,
  type DbUser
} from '../utils/permissions'

import { financeGuard } from '../utils/financeAccess'

import {
  getPathWithoutQuery,
  matchPath,
  resolveRequirement
} from '../utils/authRouteRules'

// ============================================
// 1. ТИПЫ ДЛЯ КОНФИГУРАЦИИ ТРЕБОВАНИЙ К ПУТИ
// ============================================

export interface PathRequirement {
  type: 'page' | 'role' | 'custom'
  value: string | ((user: DbUser) => boolean | Promise<boolean>)
  action?: PageAction   // Только для type: 'page'
  methods?: string[]    // 👈 HTTP-методы, к которым применяется (GET, POST, PATCH, PUT, DELETE)
  message?: string      // Кастомное сообщение об ошибке (для 403)
}

// ============================================
// 2. БЕЛЫЙ СПИСОК ПУБЛИЧНЫХ ENDPOINT'ОВ
// ============================================

const PUBLIC_PATHS = [
  '/api/auth/login',
  '/api/auth/telegram',
  '/api/auth/check',
  '/api/auth/logout',
  '/api/auth/impersonate/exit',

  // 🤝 Самостоятельная регистрация партнёра с публичной страницы (/partner, /partner/register).
  // Создаёт пользователя роли 'partner' + профиль партнёра (внутри — rate limit по IP).
  '/api/partner/register',

  '/api/permissions',
  '/api/me',

  // 🏷️ Метка текущей сборки — для клиентской проверки обновления
  // (app/plugins/app-update.client.ts). Нужна и анонимам на публичных страницах.
  '/api/version',

  '/api/price/list',
  '/api/price/list/',
  '/api/price/calc/',
  '/api/price/categories',
  '/api/price/subcategories',
  '/api/price/items',
  '/api/price/pages',
  '/api/price/details',
  '/api/price/dopworks',

  '/api/portfolio',
  '/api/portfolio/**',

  '/api/send-message',

  // 👥 Посетители сайта: анонимный «пинг» (POST /api/visitors/ping) доступен без JWT.
  // ⚠️ Проверка публичных путей идёт РАНЬШЕ требований PROTECTED_PATHS, поэтому
  // требование users:view у '/api/visitors' (ниже) не блокирует пинг по префиксу.
  '/api/visitors/ping',
  // События посетителя (клик по телефону и т. п.) — тоже без JWT
  '/api/visitors/event',
  // Батч UX-сигналов (клики/скролл-ориентиры/ошибки клиента/rage-dead/поля форм) — без JWT.
  // ⚠️ Должен быть в PUBLIC_PATHS: иначе сработает правило '/api/visitors' (users:view).
  '/api/visitors/ux',

  '/api/_nuxt_icon',
  '/api/_nuxt_icon/**',
  '/api/**/*.map',
  '/**/*.map',

  // 🗺️ Источник URL для sitemap (@nuxtjs/sitemap → sitemap.sources).
  // Публичный список ссылок на прайс и портфолио — та же информация, что и в самом sitemap.xml.
  // Без этой записи внутренний $fetch модуля получал 401 и разделы пропадали из sitemap.
  '/api/__sitemap__/urls',
]

// ============================================
// 3. КОНФИГУРАЦИЯ ПРАВ ПО ENDPOINT'АМ
// ============================================

/**
 * Является ли пользователь контрагентом (мастер/рабочий/прораб со своей записью).
 * Используется для доступа к self-эндпоинтам «только свои данные»:
 * владелец определяется на сервере по event.context.user, а не по URL,
 * поэтому подставить чужой contractorId невозможно.
 */
function isContractor(user: DbUser): boolean {
  return Boolean(
    user &&
    ['master', 'worker', 'foreman'].includes(user.contractorType || '') &&
    Number(user.contractorId || 0) > 0
  )
}

/**
 * Доступ к «Моим договорённостям»: контрагент (свои данные) ИЛИ
 * пользователь с правом objects.view (админ/менеджер — сохраняем прежнее поведение).
 */
async function hasMineAgreementsAccess(user: DbUser): Promise<boolean> {
  if (isContractor(user)) return true
  return hasUserPermission(user, 'objects', 'view')
}

// ============================================
// 💰 ФИНАНСОВЫЙ КОНТУР — готовые требования
// ============================================
// Чисто финансовые эндпоинты: нужно И право на действие, И финансовая роль
// (`FINANCE_ROLES`). Ошибочно выданное право на страницу деньги не открывает.

const canViewObjectFinance = financeGuard('objects', 'view')
const canCreateObjectFinance = financeGuard('objects', 'create')
const canEditObjectFinance = financeGuard('objects', 'edit')
const canDeleteObjectFinance = financeGuard('objects', 'delete')
const canSpecialObjectFinance = financeGuard('objects', 'special')

const canViewOperationsFinance = financeGuard('operations', 'view')
const canCreateOperationsFinance = financeGuard('operations', 'create')
const canEditOperationsFinance = financeGuard('operations', 'edit')
const canDeleteOperationsFinance = financeGuard('operations', 'delete')

const canViewContractorsFinance = financeGuard('contractors', 'view')
const canCreateContractorsFinance = financeGuard('contractors', 'create')
const canEditContractorsFinance = financeGuard('contractors', 'edit')
const canDeleteContractorsFinance = financeGuard('contractors', 'delete')
const canSpecialContractorsFinance = financeGuard('contractors', 'special')

const canViewPartnersFinance = financeGuard('partners', 'view')
const canCreatePartnersFinance = financeGuard('partners', 'create')
const canEditPartnersFinance = financeGuard('partners', 'edit')
const canDeletePartnersFinance = financeGuard('partners', 'delete')

// ============================================
// 🕒 ПОДНЕВКА (исключение по продукту)
// ============================================
// Прораб ВИДИТ ставки и суммы в подневке, поэтому эндпоинты
// `/api/works/daily-work/*` НЕ закрываются финансовым контуром — им достаточно
// права на страницу `daily-work` (это же право проверяет и UI страницы).

/**
 * Создание работы: право `works.create` (страница «Работы») ИЛИ
 * `daily-work.create` (прораб создаёт подённые назначения).
 * Для второго случая хендлер `POST /api/works` принудительно ставит
 * `workSource: 'daily'` и `paid: false` (см. server/api/works/index.post.ts).
 */
async function canCreateWork(user: DbUser): Promise<boolean> {
  if (await hasUserPermission(user, 'works', 'create')) return true
  return hasUserPermission(user, 'daily-work', 'create')
}

/**
 * Удаление работы: право `works.delete` ИЛИ `daily-work.edit`
 * (в подневке прораб редактирует день, заменяя назначения).
 * Для второго случая хендлер `DELETE /api/works/[id]` разрешает удалять
 * только подённые записи (`workSource === 'daily'`).
 */
async function canDeleteWork(user: DbUser): Promise<boolean> {
  if (await hasUserPermission(user, 'works', 'delete')) return true
  return hasUserPermission(user, 'daily-work', 'edit')
}

// ✅ Исправлено: тип теперь допускает массив требований для разных HTTP-методов
const PROTECTED_PATHS: Record<string, PathRequirement | PathRequirement[]> = {
  // ═══════════════════════════════════════════════════════════════
  // 🔐 АВТОРИЗАЦИЯ
  // ═══════════════════════════════════════════════════════════════
  '/api/auth/logout': { type: 'page', value: 'dashboard', action: 'view' },
  // 🎭 Имперсонация: начать «просмотр от имени пользователя» может только админ
  '/api/auth/impersonate': { type: 'role', value: 'admin' },

  // ═══════════════════════════════════════════════════════════════
  // 📊 ДАШБОРД
  // ═══════════════════════════════════════════════════════════════
  '/api/analytics': { type: 'page', value: 'dashboard', action: 'view' },
  // Сводка главной страницы администратора (финансы, объекты, контрагенты, задачи)
  '/api/dashboard': { type: 'role', value: 'admin' },

  // ═══════════════════════════════════════════════════════════════
  // 🏗️ ОБЪЕКТЫ (objects)
  // ═══════════════════════════════════════════════════════════════
  // ⚠️ Правила разведены по HTTP-методам: GET → view, POST → create,
  //    PUT/PATCH → edit, DELETE → delete. Раньше `PUT/DELETE /api/objects/[id]`
  //    проходили по праву `view` (и были затенены правилом-префиксом).
  // 💰 Финансовые подресурсы (`budget/balance/operations/comings/expenses/
  //    invoices/acts/contract`) дополнительно закрыты финансовым контуром:
  //    нужно И право на действие, И финансовая роль (FINANCE_ROLES).
  // 🏢 Организации (группы объектов) — нефинансовые; вложенные списки/итоги
  //    чистятся санитайзером (server/utils/financeGuard.ts).

  '/api/object-groups/[id]/objects/[objectId]': { type: 'page', value: 'objects', action: 'edit' },
  '/api/object-groups/[id]/objects': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'edit', methods: ['POST', 'PUT', 'PATCH', 'DELETE'] }
  ],
  '/api/object-groups/[id]': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'edit', methods: ['PUT', 'PATCH'] },
    { type: 'page', value: 'objects', action: 'delete', methods: ['DELETE'] }
  ],
  '/api/object-groups': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'create', methods: ['POST'] }
  ],

  // ── Объект: карточка и метаданные (ответ санитайзится) ──────────
  '/api/objects/active': { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
  '/api/objects/[id]/full': { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
  '/api/objects/[id]/group': { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },

  // ── Объект: финансы (только финансовый контур) ──────────────────
  '/api/objects/[id]/balance': { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
  '/api/objects/[id]/operations': { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
  '/api/objects/[id]/comings': { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
  '/api/objects/[id]/expenses': { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },

  '/api/objects/[id]/contract': [
    { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
    { type: 'custom', value: canEditObjectFinance, methods: ['POST', 'PUT', 'PATCH'] }
  ],
  '/api/objects/contract/[id]': [
    { type: 'custom', value: canEditObjectFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteObjectFinance, methods: ['DELETE'] }
  ],

  '/api/objects/[id]/budget': [
    { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
    { type: 'custom', value: canEditObjectFinance, methods: ['POST'] }
  ],
  '/api/objects/budget/[id]': [
    { type: 'custom', value: canEditObjectFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteObjectFinance, methods: ['DELETE'] }
  ],
  '/api/objects/budget/[id]/status': { type: 'custom', value: canEditObjectFinance, methods: ['PUT', 'PATCH'] },

  '/api/objects/[id]/acts': [
    { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
    { type: 'custom', value: canEditObjectFinance, methods: ['POST'] }
  ],
  '/api/objects/acts/[id]': [
    { type: 'custom', value: canEditObjectFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteObjectFinance, methods: ['DELETE'] }
  ],

  '/api/objects/[id]/invoices': [
    { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
    { type: 'custom', value: canEditObjectFinance, methods: ['POST'] }
  ],
  '/api/objects/invoices/[id]': [
    { type: 'custom', value: canEditObjectFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteObjectFinance, methods: ['DELETE'] }
  ],

  // Договоры субподряда (вкладка «Подрядчики»): суммы договоров — финансы
  '/api/objects/[id]/subcontract-agreements': [
    { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
    { type: 'custom', value: canEditObjectFinance, methods: ['POST'] }
  ],
  '/api/objects/subcontract-agreements/[id]': [
    { type: 'custom', value: canEditObjectFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteObjectFinance, methods: ['DELETE'] }
  ],

  // ── Объект: CRUD (ответ санитайзится: без денежных колонок) ─────
  '/api/objects': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'create', methods: ['POST'] }
  ],
  '/api/objects/[id]': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'edit', methods: ['PUT', 'PATCH'] },
    { type: 'page', value: 'objects', action: 'delete', methods: ['DELETE'] }
  ],

  // ═══════════════════════════════════════════════════════════════
  // 💰 ФИНАНСОВЫЕ ОПЕРАЦИИ (operations = comings + expenses)
  // ═══════════════════════════════════════════════════════════════
  // Всё это — чистые деньги: только финансовый контур (FINANCE_ROLES) + право страницы.
  '/api/comings': [
    { type: 'custom', value: canViewOperationsFinance, methods: ['GET'] },
    { type: 'custom', value: canCreateOperationsFinance, methods: ['POST'] }
  ],
  '/api/comings/[id]': [
    { type: 'custom', value: canViewOperationsFinance, methods: ['GET'] },
    { type: 'custom', value: canEditOperationsFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteOperationsFinance, methods: ['DELETE'] }
  ],
  '/api/expenses/stats': { type: 'custom', value: canViewOperationsFinance, methods: ['GET'] },
  '/api/expenses': [
    { type: 'custom', value: canViewOperationsFinance, methods: ['GET'] },
    { type: 'custom', value: canCreateOperationsFinance, methods: ['POST'] }
  ],
  '/api/expenses/[id]': [
    { type: 'custom', value: canViewOperationsFinance, methods: ['GET'] },
    { type: 'custom', value: canEditOperationsFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteOperationsFinance, methods: ['DELETE'] }
  ],
  '/api/balance': { type: 'custom', value: canViewOperationsFinance, methods: ['GET'] },
  '/api/salary-deductions': { type: 'custom', value: canViewOperationsFinance, methods: ['GET'] },

  // ═══════════════════════════════════════════════════════════════
  // 📦 МАТЕРИАЛЫ (materials)
  // ═══════════════════════════════════════════════════════════════
  // Право страницы остаётся за матрицей; суммы (`amount`) вырезаются
  // санитайзером для не-финансовых ролей (server/utils/financeGuard.ts).
  '/api/materials': [
    { type: 'page', value: 'materials', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'materials', action: 'create', methods: ['POST'] }
  ],
  // Отметка «чек есть»: реальный маршрут — server/api/materials/[id]/toggle-check.ts
  // (URL `/api/materials/:id/toggle-check`). Раньше ключ был записан как
  // '/api/materials/toggle-check/[id]' — регулярка не матчила реальный путь,
  // правило не срабатывало, и запрос ловился префиксом '/api/materials'
  // (там только GET/POST) → fail-closed 403 «Метод PATCH запрещён» даже у админа.
  '/api/materials/[id]/toggle-check': {
    type: 'page',
    value: 'materials',
    action: 'special',
    methods: ['PATCH']
  },
  '/api/materials/[id]': [
    { type: 'page', value: 'materials', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'materials', action: 'edit', methods: ['PUT', 'PATCH'] },
    { type: 'page', value: 'materials', action: 'delete', methods: ['DELETE'] }
  ],

  // ═══════════════════════════════════════════════════════════════
  // 🔨 РАБОТЫ (works)
  // ═══════════════════════════════════════════════════════════════
  // ✅ Self-эндпоинт «Мои договорённости» (только свои данные): контрагент
  //    получает доступ по isContractor (ID определяется на сервере), а админ/менеджер —
  //    по праву objects.view. Специфичность матчинга гарантирует, что это правило
  //    выигрывает у общего `/api/works`.
  '/api/works/agreements/mine': { type: 'custom', value: hasMineAgreementsAccess, methods: ['GET'] },

  // Заявки на объём по прайс-карточкам (подтверждение/отклонение) — финконтур + objects.special.
  '/api/works/agreements/[id]/confirm-proposal': {
    type: 'custom',
    value: canSpecialObjectFinance,
    methods: ['POST']
  },
  '/api/works/agreements/[id]/reject-proposal': {
    type: 'custom',
    value: canSpecialObjectFinance,
    methods: ['POST']
  },

  // 🕒 ПОДНЕВКА: прораб ВИДИТ ставки и суммы — финансовым контуром не закрываем.
  //    Право страницы `daily-work` (совпадает с проверкой UI страницы).
  '/api/works/daily-work/active-objects': { type: 'page', value: 'daily-work', action: 'view', methods: ['GET'] },
  '/api/works/daily-work/daily-assignments': { type: 'page', value: 'daily-work', action: 'view', methods: ['GET'] },
  '/api/works/daily-work/workers-with-daily-rate': { type: 'page', value: 'daily-work', action: 'view', methods: ['GET'] },
  // Журнал изменений и управление ставками — спец. операции подневки.
  '/api/works/daily-work/log': { type: 'page', value: 'daily-work', action: 'special', methods: ['GET'] },
  '/api/works/daily-work/rates': { type: 'page', value: 'daily-work', action: 'special', methods: ['GET'] },
  '/api/works/daily-work/rates/[type]/[id]': { type: 'page', value: 'daily-work', action: 'special', methods: ['PATCH'] },
  '/api/works/daily-work/bulk': { type: 'page', value: 'daily-work', action: 'create', methods: ['POST'] },

  // Оплата работ — движение денег (баланс контрагента, totalWorks объекта) → финконтур.
  '/api/works/pay-work/[id]': { type: 'custom', value: financeGuard('works', 'special') },
  '/api/works/create-and-pay': { type: 'custom', value: financeGuard('works', 'special') },

  // Приёмка/отклонение работ деньгами не оперируют — право страницы.
  '/api/works/accept/[id]': { type: 'page', value: 'works', action: 'special' },
  '/api/works/reject/[id]': { type: 'page', value: 'works', action: 'special' },

  // Договорённости (agreements) — суммы, привязаны к objects → финконтур.
  '/api/works/agreements/[id]/accept': { type: 'custom', value: canSpecialObjectFinance },
  '/api/works/agreements': [
    { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
    { type: 'custom', value: canCreateObjectFinance, methods: ['POST'] }
  ],
  '/api/works/agreements/[id]': [
    { type: 'custom', value: canViewObjectFinance, methods: ['GET'] },
    { type: 'custom', value: canEditObjectFinance, methods: ['PATCH', 'PUT'] },
    { type: 'custom', value: canDeleteObjectFinance, methods: ['DELETE'] }
  ],

  // Список/единичная работа: право страницы; сумма (`workerAmount`) вырезается
  // санитайзером. Создание/удаление доступно и прорабу — через право `daily-work`
  // (хендлеры дополнительно ограничивают такие записи признаком `workSource = 'daily'`).
  '/api/works': [
    { type: 'page', value: 'works', action: 'view', methods: ['GET'] },
    { type: 'custom', value: canCreateWork, methods: ['POST'] }
  ],
  '/api/works/[id]': [
    { type: 'page', value: 'works', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'works', action: 'edit', methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteWork, methods: ['DELETE'] }
  ],

  // ═══════════════════════════════════════════════════════════════
  // 👥 КОНТРАГЕНТЫ (contractors)
  // ═══════════════════════════════════════════════════════════════
  // ✅ Self-эндпоинты «только свои данные»: доступ для контрагента (master/worker/foreman).
  //    id/type определяются на сервере из авторизованного пользователя, а не из URL,
  //    поэтому дать доступ к ним безопасно и без широких прав `contractors.view`.
  //    ВАЖНО: эти записи должны идти ДО `/api/contractors/[type]`, т.к. первый match выигрывает.
  '/api/contractors/me': { type: 'custom', value: isContractor },
  '/api/contractors/me/incomes': { type: 'custom', value: isContractor },
  '/api/contractors/me/expenses': { type: 'custom', value: isContractor },
  '/api/contractors/me/daily-stats': { type: 'custom', value: isContractor },
  '/api/contractors/me/daily-recent': { type: 'custom', value: isContractor },

  // Чужие контрагенты: чтение — по праву страницы (balance/dailyRate вырезаются
  // санитайзером), запись и чисто финансовые подресурсы — только финконтур.
  '/api/contractors/[type]/[id]/expenses': { type: 'custom', value: canViewContractorsFinance, methods: ['GET'] },
  '/api/contractors/[type]/[id]/incomes': { type: 'custom', value: canViewContractorsFinance, methods: ['GET'] },
  '/api/contractors/[type]/[id]/daily-stats': { type: 'custom', value: canViewContractorsFinance, methods: ['GET'] },
  '/api/contractors/[type]/[id]/recalculate-balance': { type: 'custom', value: canSpecialContractorsFinance },
  '/api/contractors/[type]/[id]': [
    { type: 'page', value: 'contractors', action: 'view', methods: ['GET'] },
    { type: 'custom', value: canEditContractorsFinance, methods: ['PUT', 'PATCH'] },
    { type: 'custom', value: canDeleteContractorsFinance, methods: ['DELETE'] }
  ],
  '/api/contractors/[type]': [
    { type: 'page', value: 'contractors', action: 'view', methods: ['GET'] },
    { type: 'custom', value: canCreateContractorsFinance, methods: ['POST'] }
  ],

  // ═══════════════════════════════════════════════════════════════
  // 💲 ПРАЙС-ЛИСТ (price)
  // ═══════════════════════════════════════════════════════════════
  '/api/price/[entity]': { type: 'page', value: 'price', action: 'create' },
  '/api/price/[entity]/[id]': { type: 'page', value: 'price', action: 'edit' },
  '/api/price/[entity]/reorder': { type: 'page', value: 'price', action: 'special' },

  // ═══════════════════════════════════════════════════════════════
  // 📁 ПОРТФОЛИО (portfolio)
  // ═══════════════════════════════════════════════════════════════
  '/api/portfolio/[slug]': { type: 'page', value: 'portfolio', action: 'view' },
  '/api/portfolio/[slug]/images': { type: 'page', value: 'portfolio', action: 'view' },
  '/api/portfolio/[slug]/works': { type: 'page', value: 'portfolio', action: 'view' },
  '/api/portfolio/[slug]/size': { type: 'page', value: 'portfolio', action: 'view' },

  // ═══════════════════════════════════════════════════════════════
  // 📋 ДОСКИ ЗАДАЧ (boards) — v2
  // ═══════════════════════════════════════════════════════════════
  // Всё под правами страницы `boards`: чтение — view, создание — create,
  // изменение — edit, удаление — delete, drag & drop (порядок) — special.
  // ⚠️ Шаблоны с [id]/[columnId] матчатся как регулярка (см. matchPath),
  //    поэтому вложенные маршруты не перекрываются общим '/api/boards'.
  '/api/boards/folders/order': { type: 'page', value: 'boards', action: 'special' },
  '/api/boards/folders/[id]/boards': { type: 'page', value: 'boards', action: 'view' },
  '/api/boards/folders/[id]': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'boards', action: 'delete', methods: ['DELETE'] }
  ],
  '/api/boards/folders': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'create', methods: ['POST'] }
  ],
  // Справочник исполнителей задач: только чтение, право boards:view
  // (отдельный эндпоинт, т.к. '/api/users' требует users:view)
  '/api/boards/assignees': { type: 'page', value: 'boards', action: 'view' },
  '/api/boards/[id]/columns/order': { type: 'page', value: 'boards', action: 'special' },
  '/api/boards/[id]/columns/[columnId]': [
    { type: 'page', value: 'boards', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'boards', action: 'delete', methods: ['DELETE'] }
  ],
  '/api/boards/[id]/columns': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'create', methods: ['POST'] }
  ],
  '/api/boards/[id]/tasks/order': { type: 'page', value: 'boards', action: 'special' },
  '/api/boards/[id]/tasks': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'create', methods: ['POST'] }
  ],
  '/api/boards/[id]/snapshot': { type: 'page', value: 'boards', action: 'view' },
  // Журнал изменений доски (лента/фильтры) — только чтение, право boards:view
  '/api/boards/[id]/log': { type: 'page', value: 'boards', action: 'view' },
  // 👥 Подписки на доски (таблица board_subscribers):
  // - «мои подписки» (личные настройки) — чтение, boards:view;
  // - своя подписка (колокольчик в шапке доски) — boards:view, userId из JWT;
  // - список/добавление подписчиков (настройки доски) — view / edit;
  // - удаление подписчика (настройки доски) — edit.
  // ⚠️ Маска '/api/boards/subscriptions' точнее '/api/boards/[id]'
  //    (9 против 8 по patternSpecificity) — правило прописано явно.
  '/api/boards/subscriptions': { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
  '/api/boards/[id]/subscription': { type: 'page', value: 'boards', action: 'view', methods: ['PUT'] },
  '/api/boards/[id]/subscribers': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'edit', methods: ['POST'] }
  ],
  '/api/boards/[id]/subscribers/[userId]': {
    type: 'page',
    value: 'boards',
    action: 'edit',
    methods: ['DELETE']
  },
  // Настройки доски (индивидуальные): чтение — view, изменение — edit
  '/api/boards/[id]/settings': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'edit', methods: ['PUT'] }
  ],
  '/api/boards/[id]': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'boards', action: 'delete', methods: ['DELETE'] }
  ],
  // 🎯 Подписки на ЗАДАЧИ (таблица board_task_subscribers):
  // - «мои подписки на задачи» — чтение, boards:view;
  // - своя подписка (колокольчик в карточке задачи) — boards:view, userId из JWT;
  // - список/добавление подписчиков задачи — view / edit;
  // - удаление подписчика задачи — edit.
  // ⚠️ Маска '/api/boards/tasks/subscriptions' точнее '/api/boards/tasks/[id]'
  //    (статический сегмент длиннее) — правило прописано явно.
  '/api/boards/tasks/subscriptions': { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
  '/api/boards/tasks/[id]/subscription': { type: 'page', value: 'boards', action: 'view', methods: ['PUT'] },
  '/api/boards/tasks/[id]/subscribers': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'edit', methods: ['POST'] }
  ],
  '/api/boards/tasks/[id]/subscribers/[userId]': {
    type: 'page',
    value: 'boards',
    action: 'edit',
    methods: ['DELETE']
  },
  '/api/boards/tasks/[id]/subtasks/order': { type: 'page', value: 'boards', action: 'special' },
  '/api/boards/tasks/[id]/subtasks': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'create', methods: ['POST'] }
  ],
  '/api/boards/tasks/[id]/comments': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'create', methods: ['POST'] }
  ],
  // Возврат задачи на прежнее место (кнопка «Вернуть» и тост «Отменить» после завершения)
  '/api/boards/tasks/[id]/restore': { type: 'page', value: 'boards', action: 'edit' },
  '/api/boards/tasks/[id]': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'boards', action: 'delete', methods: ['DELETE'] }
  ],
  '/api/boards/subtasks/[id]': [
    { type: 'page', value: 'boards', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'boards', action: 'delete', methods: ['DELETE'] }
  ],
  '/api/boards/comments/[id]': [
    { type: 'page', value: 'boards', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'boards', action: 'delete', methods: ['DELETE'] }
  ],
  '/api/boards': [
    { type: 'page', value: 'boards', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'boards', action: 'create', methods: ['POST'] }
  ],

  // ═══════════════════════════════════════════════════════════════
  // 👤 ПОЛЬЗОВАТЕЛИ (users)
  // ═══════════════════════════════════════════════════════════════
  '/api/users': { type: 'page', value: 'users', action: 'view' },
  '/api/users/[id]': { type: 'page', value: 'users', action: 'view' },

  // ═══════════════════════════════════════════════════════════════
  // ⚙️ ЛИЧНЫЕ НАСТРОЙКИ ПОЛЬЗОВАТЕЛЯ (user_settings)
  // ═══════════════════════════════════════════════════════════════
  // Любой авторизованный пользователь — и только СВОИ данные:
  // userId берётся из event.context.user (JWT), а не из запроса.
  // ⚠️ Шаблон '/api/settings' матчится как ПРЕФИКС — будущие админские
  // эндпоинты чужих настроек вешать под /api/users/[id]/settings, а не под
  // /api/settings/... (иначе они унаследуют доступ «любому авторизованному»).
  '/api/settings': [
    { type: 'custom', value: (user) => Number(user?.id) > 0, methods: ['GET'] },
    { type: 'custom', value: (user) => Number(user?.id) > 0, methods: ['PUT'] }
  ],
  '/api/settings/reset': {
    type: 'custom',
    value: (user) => Number(user?.id) > 0,
    methods: ['POST']
  },

  // ═══════════════════════════════════════════════════════════════
  // 🔔 ЦЕНТР УВЕДОМЛЕНИЙ (user_notifications)
  // ═══════════════════════════════════════════════════════════════
  // Любой авторизованный пользователь — и только СВОИ уведомления:
  // userId берётся из event.context.user (JWT), а не из запроса.
  // Шаблон матчится как ПРЕФИКС: покрывает /api/notifications,
  // /api/notifications/unread-count, /api/notifications/read-all,
  // /api/notifications/prefs (GET/PUT) и /api/notifications/[id]/read.
  // Fail-closed: другие методы → 403.
  '/api/notifications': [
    { type: 'custom', value: (user) => Number(user?.id) > 0, methods: ['GET'] },
    { type: 'custom', value: (user) => Number(user?.id) > 0, methods: ['POST'] },
    { type: 'custom', value: (user) => Number(user?.id) > 0, methods: ['PUT'] }
  ],

  // ═══════════════════════════════════════════════════════════════
  // ⚙️ НАСТРОЙКИ ПРАВ (settings)
  // ═══════════════════════════════════════════════════════════════
  // Пакетная матрица доступа: чтение — settings.view, сохранение — settings.edit
  '/api/permissions/matrix': [
    { type: 'page', value: 'settings', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'settings', action: 'edit', methods: ['PUT'] }
  ],
  // Сброс/копирование: middleware требует settings.edit, handler дополнительно проверяет роль admin
  '/api/permissions/roles/copy': { type: 'page', value: 'settings', action: 'edit' },
  '/api/permissions/roles/[role]/reset': { type: 'page', value: 'settings', action: 'edit' },
  '/api/permissions/init': { type: 'role', value: 'admin' },

  // ═══════════════════════════════════════════════════════════════
  // 🟢 ОНЛАЙН (online)
  // ═══════════════════════════════════════════════════════════════
  '/api/online': { type: 'page', value: 'users', action: 'view' },

  // 🗑️ Удаление визита из истории посетителей — только администратор.
  // ⚠️ Должно идти ПЕРЕД '/api/visitors', иначе сработает префикс с users.view.
  '/api/visitors/history/[id]': { type: 'role', value: 'admin', methods: ['DELETE'] },

  // 👥 Посетители публичного сайта (список) — та же аудитория, что у списка онлайна.
  // (POST /api/visitors/ping остаётся публичным — см. PUBLIC_PATHS).
  '/api/visitors': { type: 'page', value: 'users', action: 'view' },

  // ═══════════════════════════════════════════════════════════════
  // 🧾 СЧЕТА НА ОПЛАТУ (модуль «Счета»)
  // ═══════════════════════════════════════════════════════════════
  // Пока RBAC не доделан — доступ только администраторам (роль admin).
  // Когда появится page-slug `invoices`, заменить на type: 'page'.
  // Префикс покрывает и вложенные пути, в т.ч. /api/invoices/print-assets
  // (подпись и печать для печатной формы: server/assets/invoices/*.png).
  '/api/invoices': { type: 'role', value: 'admin' },
  // 🏢 Реквизиты контрагента из DaData — прокси, чтобы токен не попадал в браузер
  '/api/dadata': { type: 'role', value: 'admin' },

  // 📊 Аналитика (Яндекс Вебмастер, страница /cabinet/analytics): пока только администратор.
  // Префикс покрывает /api/search-analytics/pages, /page, /refresh, /check, /auto,
  // а также сквозные /overview, /queries, /opportunities.
  // ⚠️ Не '/api/analytics': этот путь уже занят правилом дашборда выше.
  '/api/search-analytics': { type: 'role', value: 'admin' },

  // ═══════════════════════════════════════════════════════════════
  // 🧪 ТЕСТ / ПАРСИНГ РЕЕСТРА РГР (reestr.rgr.ru)
  // ═══════════════════════════════════════════════════════════════
  // Используется блоком RgrRealtors на /cabinet/testpage2 (пункт меню «Тест2»).
  // Телефоны риелторов собираются по требованию; право — как у страницы: test.view.
  '/api/rgr/realtors': { type: 'page', value: 'test', action: 'view' },
  '/api/rgr/phones': { type: 'page', value: 'test', action: 'view' },

  // ═══════════════════════════════════════════════════════════════
  // 🛡️ АДМИН-ПАНЕЛЬ
  // ═══════════════════════════════════════════════════════════════
  // ═══════════════════════════════════════════════════════════════════
  // 🤝 ПАРТНЁРЫ (партнёрская программа: риелторы, дизайнеры)
  // ═══════════════════════════════════════════════════════════════════
  // Личный кабинет партнёра (self). Доступ только у роли 'partner'.
  // Используем ТОЧНЫЙ путь (не /api/partner), чтобы не пересечься с /api/partners.
  '/api/partner/me': { type: 'custom', value: (user) => user.role === 'partner' },
  '/api/partner/check-phone': { type: 'custom', value: (user) => user.role === 'partner' },
  // Передача клиента партнёром (POST /api/partner/leads): только роль 'partner',
  // профиль партнёра и его активность проверяет сам обработчик.
  '/api/partner/leads': { type: 'custom', value: (user) => user.role === 'partner' },

  // Админ: управление партнёрами (выплаты/проценты = финансы → финконтур + право страницы)
  '/api/partners': [
    { type: 'custom', value: canViewPartnersFinance, methods: ['GET'] },
    { type: 'custom', value: canCreatePartnersFinance, methods: ['POST'] }
  ],
  '/api/partners/[id]': [
    { type: 'custom', value: canViewPartnersFinance, methods: ['GET'] },
    { type: 'custom', value: canEditPartnersFinance, methods: ['PUT'] },
    { type: 'custom', value: canDeletePartnersFinance, methods: ['DELETE'] }
  ],

  // Админ: управление сделками (лидами)
  // (GET/POST /api/partners/[id]/leads покрываются префиксом /api/partners выше)
  '/api/partner-leads/[id]': [
    { type: 'custom', value: canViewPartnersFinance, methods: ['GET'] },
    { type: 'custom', value: canEditPartnersFinance, methods: ['PUT'] },
    { type: 'custom', value: canDeletePartnersFinance, methods: ['DELETE'] }
  ],

  // 🪵 Серверные логи (страница «Диагностика»): только администратор.
  // ⚠️ Должно идти ПЕРЕД '/api/admin/**' (роль manager), иначе сработает префикс.
  '/api/admin/logs': { type: 'role', value: 'admin' },

  '/api/admin/**': { type: 'role', value: 'manager' },
}

// ============================================
// 4. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ РОУТИНГА
// ============================================
// Матчинг путей и выбор самого специфичного правила вынесены в
// server/utils/authRouteRules.ts (чистые функции + покрыты unit-тестами).

function isPublicPath(path: string): boolean {
  for (const publicPath of PUBLIC_PATHS) {
    if (publicPath.includes('**')) {
      if (matchPath(publicPath, path)) return true
      continue
    }
    if (publicPath.includes('[')) {
      if (matchPath(publicPath, path)) return true
      continue
    }
    if (path === publicPath) return true
    if (path.startsWith(publicPath + '?')) return true
    if (publicPath.endsWith('/') && path.startsWith(publicPath)) return true
  }
  return false
}

// ============================================
// 5. ОСНОВНОЙ ОБРАБОТЧИК
// ============================================

export default defineEventHandler(async (event) => {
  const path = getPathWithoutQuery(event.path)
  const method = event.method

  const isPermissionsPath = path.startsWith('/api/permissions')

  // Пропускаем не-API запросы (страницы, статика, etc.)
  if (!path.startsWith('/api/')) {
    return
  }

  // Пропускаем публичные эндпоинты
  if (isPublicPath(path)) {
    if (isPermissionsPath) {
      console.log(`[AuthMiddleware] ⏭️  Пропущен как публичный: ${path}`)
    }
    return
  }

  // ✅ Исправлено: убран дублирующий вызов до try
  // ✅ Исправлено: передаётся method; выигрывает САМОЕ СПЕЦИФИЧНОЕ правило
  const { requirement, methodNotAllowed } = resolveRequirement(PROTECTED_PATHS, path, method)

  try {
    // ============================================
    // 1. ПРОВЕРКА АВТОРИЗАЦИИ
    // ============================================
    const user = await verifyAuth(event)
    event.context.user = user

    // ============================================
    // 🎭 READ-ONLY GUARD (режим просмотра от имени пользователя)
    // ============================================
    // В режиме имперсонации запрещены любые изменения — только чтение
    // (GET/HEAD/OPTIONS). Мутации исполнялись бы от имени целевого пользователя.
    if (event.context.impersonating) {
      const httpMethod = (method || 'GET').toUpperCase()
      if (httpMethod !== 'GET' && httpMethod !== 'HEAD' && httpMethod !== 'OPTIONS') {
        throw createError({
          statusCode: 403,
          statusMessage: 'Режим просмотра: изменения запрещены'
        })
      }
    }

    if (isPermissionsPath) {
      console.log(`[AuthMiddleware] 🔐 Запрос: ${path} [${method}] | User: ID=${user.id}, роль=${user.role}`)
    }

    // ============================================
    // 2. ПРОВЕРКА НАЛИЧИЯ ТРЕБОВАНИЙ
    // ============================================

    // Если требований нет — доступ разрешён (эндпоинт не защищён правами)
    if (!requirement) {
      // Fail-closed: путь защищён, но для этого HTTP-метода правило не разрешено
      if (methodNotAllowed) {
        throw createError({
          statusCode: 403,
          statusMessage: `Метод ${(method || 'GET').toUpperCase()} запрещён для этого раздела`
        })
      }

      if (isPermissionsPath) {
        console.log(`[AuthMiddleware] ℹ️  Нет требований к пути, доступ разрешён`)
      }
      return
    }

    // ============================================
    // 3. ПРОВЕРКА ПРАВ (делегирование в utils)
    // ============================================
    if (requirement.type === 'page') {
      const pageSlug = requirement.value as string
      const action = requirement.action || 'view'

      const hasAccess = await hasUserPermission(user, pageSlug, action)

      if (isPermissionsPath) {
        console.log(`[AuthMiddleware] 🔎 Проверка: ${pageSlug}.${action} → ${hasAccess ? '✅' : '❌'}`)
      }

      if (!hasAccess) {
        throw createError({
          statusCode: 403,
          statusMessage: requirement.message || `Доступ запрещён. Требуется право: ${pageSlug}.${action}`
        })
      }
    }
    else if (requirement.type === 'role') {
      const requiredRole = requirement.value as Role

      if (!hasRequiredRoleLevel(user.role, requiredRole)) {
        if (isPermissionsPath) {
          const userLevel = ROLE_LEVELS[user.role as Role] ?? 0
          const requiredLevel = ROLE_LEVELS[requiredRole] ?? 0
          console.log(`[AuthMiddleware] ❌ Роль: ${user.role}(${userLevel}) < ${requiredRole}(${requiredLevel})`)
        }
        throw createError({
          statusCode: 403,
          statusMessage: requirement.message || `Доступ запрещён. Требуется роль не ниже: ${requiredRole}`
        })
      }

      if (isPermissionsPath) {
        console.log(`[AuthMiddleware] ✅ Роль подходит: ${user.role} ≥ ${requiredRole}`)
      }
    }
    else if (requirement.type === 'custom' && typeof requirement.value === 'function') {
      const customCheck = requirement.value as (user: DbUser) => boolean | Promise<boolean>
      const result = await customCheck(user)

      if (!result) {
        throw createError({
          statusCode: 403,
          statusMessage: requirement.message || 'Доступ запрещён'
        })
      }
    }
  }
  catch (error: any) {
    if (isPermissionsPath) {
      console.error(`[AuthMiddleware] ❌ Ошибка:`, {
        statusCode: error.statusCode,
        message: error.message,
      })
    }

    if (error instanceof Error && 'statusCode' in error) {
      if (error.statusCode === 401 || error.statusCode === 403) {
        throw error
      }
    }

    console.error('[AuthMiddleware] Непредвиденная ошибка:', error)
    throw createError({
      statusCode: 401,
      statusMessage: 'Требуется авторизация'
    })
  }
})

// Экспорт политики путей — для unit-тестов (tests/auth-route-rules.test.ts).
// Nitro использует только default-экспорт (обработчик), именованные игнорируются.
export { PROTECTED_PATHS, PUBLIC_PATHS }
