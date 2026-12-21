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

  '/api/permissions',
  '/api/me',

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
  // ✅ Специфичный маршрут должен идти ДО общих `/api/objects` и `/api/objects/[id]`,
  //    т.к. первый match выигрывает (matchPath для `/api/objects` матчит любой вложенный путь).
  '/api/objects/active': { type: 'page', value: 'objects', action: 'view' },

  // 🏢 ОРГАНИЗАЦИИ (группы объектов одного клиента)
  // ⚠️ Специфичные маршруты — ДО общего '/api/object-groups' (он матчит любой вложенный путь).
  '/api/object-groups/[id]/objects/[objectId]': { type: 'page', value: 'objects', action: 'edit' },
  '/api/object-groups/[id]/objects': { type: 'page', value: 'objects', action: 'edit' },
  '/api/object-groups/[id]': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'edit', methods: ['PUT', 'PATCH', 'DELETE'] }
  ],
  '/api/object-groups': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'create', methods: ['POST'] }
  ],

  '/api/objects': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/': { type: 'page', value: 'objects', action: 'create' },
  '/api/objects/[id]': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/[id]/full': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/[id]/contract': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/[id]/balance': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/[id]/operations': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/[id]/comings': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/[id]/expenses': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/contract/[id]': { type: 'page', value: 'objects', action: 'edit' },

  '/api/objects/[id]/budget': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/budget/[id]': { type: 'page', value: 'objects', action: 'edit' },
  '/api/objects/budget/[id]/status': { type: 'page', value: 'objects', action: 'edit' },

  '/api/objects/[id]/acts': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/acts/[id]': { type: 'page', value: 'objects', action: 'edit' },

  '/api/objects/[id]/invoices': { type: 'page', value: 'objects', action: 'view' },
  '/api/objects/invoices/[id]': { type: 'page', value: 'objects', action: 'edit' },

  // ═══════════════════════════════════════════════════════════════
  // 💰 ФИНАНСОВЫЕ ОПЕРАЦИИ (operations = comings + expenses)
  // ═══════════════════════════════════════════════════════════════
  '/api/comings': { type: 'page', value: 'operations', action: 'view' },
  '/api/comings/[id]': { type: 'page', value: 'operations', action: 'view' },
  '/api/expenses': { type: 'page', value: 'operations', action: 'view' },
  '/api/expenses/[id]': { type: 'page', value: 'operations', action: 'view' },
  '/api/expenses/stats': { type: 'page', value: 'operations', action: 'view' },
  '/api/balance': { type: 'page', value: 'operations', action: 'view' },
  '/api/salary-deductions': { type: 'page', value: 'operations', action: 'view' },

  // ═══════════════════════════════════════════════════════════════
  // 📦 МАТЕРИАЛЫ (materials)
  // ═══════════════════════════════════════════════════════════════
  '/api/materials': { type: 'page', value: 'materials', action: 'view' },
  '/api/materials/[id]': { type: 'page', value: 'materials', action: 'view' },
  '/api/materials/toggle-check/[id]': { type: 'page', value: 'materials', action: 'special' },

  // ═══════════════════════════════════════════════════════════════
  // 🔨 РАБОТЫ (works)
  // ═══════════════════════════════════════════════════════════════
  // ✅ Self-эндпоинт «Мои договорённости» (только свои данные): контрагент
  //    получает доступ по isContractor (ID определяется на сервере), а админ/менеджер —
  //    по праву objects.view (как раньше). ВАЖНО: этот паттерн ДОЛЖЕН идти ДО `/api/works`,
  //    т.к. `/api/works` матчит любой вложенный путь через startsWith
  //    (иначе `/api/works/agreements/mine` попадёт под требование `works.view`).
  '/api/works/agreements/mine': { type: 'custom', value: hasMineAgreementsAccess, methods: ['GET'] },

  // Заявки на объём по прайс-карточкам (подтверждение/отклонение) — право objects.special,
  // как у приёмки договорённостей. ВАЖНО: до `/api/works` — иначе матчится startsWith'ом
  // и требование превратится в works.view (см. комментарий выше про mine).
  '/api/works/agreements/[id]/confirm-proposal': {
    type: 'page',
    value: 'objects',
    action: 'special',
    methods: ['POST']
  },
  '/api/works/agreements/[id]/reject-proposal': {
    type: 'page',
    value: 'objects',
    action: 'special',
    methods: ['POST']
  },

  '/api/works': { type: 'page', value: 'works', action: 'view' },
  '/api/works/[id]': { type: 'page', value: 'works', action: 'view' },
  '/api/works/daily-work/active-objects': { type: 'page', value: 'works', action: 'view' },
  '/api/works/daily-work/daily-assignments': { type: 'page', value: 'works', action: 'view' },
  '/api/works/daily-work/workers-with-daily-rate': { type: 'page', value: 'works', action: 'view' },
  '/api/works/daily-work/bulk': { type: 'page', value: 'works', action: 'create' },

  '/api/works/accept/[id]': { type: 'page', value: 'works', action: 'special' },
  '/api/works/reject/[id]': { type: 'page', value: 'works', action: 'special' },
  '/api/works/pay-work/[id]': { type: 'page', value: 'works', action: 'special' },
  '/api/works/create-and-pay': { type: 'page', value: 'works', action: 'special' },

  // Договорённости (agreements) — привязаны к objects
  // ✅ Теперь разные методы проверяются по разным правилам
  '/api/works/agreements': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'create', methods: ['POST'] }
  ],
  '/api/works/agreements/[id]': [
    { type: 'page', value: 'objects', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'objects', action: 'edit', methods: ['PATCH', 'PUT'] },
    { type: 'page', value: 'objects', action: 'delete', methods: ['DELETE'] }
  ],
  '/api/works/agreements/[id]/accept': { 
    type: 'page', 
    value: 'objects', 
    action: 'special' 
  },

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

  '/api/contractors/[type]': { type: 'page', value: 'contractors', action: 'view' },
  '/api/contractors/[type]/[id]': { type: 'page', value: 'contractors', action: 'view' },
  '/api/contractors/[type]/[id]/expenses': { type: 'page', value: 'contractors', action: 'view' },
  '/api/contractors/[type]/[id]/incomes': { type: 'page', value: 'contractors', action: 'view' },
  '/api/contractors/[type]/[id]/recalculate-balance': { type: 'page', value: 'contractors', action: 'special' },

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
  // 📋 ДОСКИ ЗАДАЧ (boards)
  // ═══════════════════════════════════════════════════════════════
  '/api/boards': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/folders': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/folders/[id]': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/folders/[id]/boards': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/folders/order': { type: 'page', value: 'objects', action: 'edit' },
  '/api/boards/tags': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/[id]': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/[id]/columns': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/[id]/columns/order': { type: 'page', value: 'objects', action: 'edit' },
  '/api/boards/[id]/tasks': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/[id]/tasks/order': { type: 'page', value: 'objects', action: 'edit' },
  '/api/boards/tasks/[id]': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/tasks/[id]/subtasks': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/tasks/[id]/attachments': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/tasks/[id]/comments': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/tasks/[id]/tags': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/subtasks/[id]': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/subtasks/[id]/complete': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/boards/subtasks/[id]/reorder': { type: 'page', value: 'objects', action: 'edit' },

  '/api/attachments': { type: 'page', value: 'dashboard', action: 'view' },
  '/api/comments': { type: 'page', value: 'dashboard', action: 'view' },

  // ═══════════════════════════════════════════════════════════════
  // 👤 ПОЛЬЗОВАТЕЛИ (users)
  // ═══════════════════════════════════════════════════════════════
  '/api/users': { type: 'page', value: 'users', action: 'view' },
  '/api/users/[id]': { type: 'page', value: 'users', action: 'view' },

  // ═══════════════════════════════════════════════════════════════
  // ⚙️ НАСТРОЙКИ ПРАВ (settings)
  // ═══════════════════════════════════════════════════════════════
  '/api/permissions/pages': { type: 'page', value: 'settings', action: 'view' },
  '/api/permissions/pages/[slug]': { type: 'page', value: 'settings', action: 'edit' },
  '/api/permissions/roles': { type: 'page', value: 'settings', action: 'view' },
  '/api/permissions/roles/[role]': { type: 'page', value: 'settings', action: 'edit' },
  '/api/permissions/roles/copy': { type: 'page', value: 'settings', action: 'special' },
  '/api/permissions/roles/[role]/reset': { type: 'page', value: 'settings', action: 'special' },
  '/api/permissions/users': { type: 'page', value: 'settings', action: 'view' },
  '/api/permissions/users/[id]/overrides': { type: 'page', value: 'settings', action: 'edit' },
  '/api/permissions/users/[id]/overrides/[pageSlug]': { type: 'page', value: 'settings', action: 'edit' },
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
  // Префикс покрывает /api/search-analytics/pages, /page, /refresh, /check, /auto.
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

  // Админ: управление партнёрами
  '/api/partners': [
    { type: 'page', value: 'partners', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'partners', action: 'create', methods: ['POST'] },
  ],
  '/api/partners/[id]': [
    { type: 'page', value: 'partners', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'partners', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'partners', action: 'delete', methods: ['DELETE'] },
  ],

  // Админ: управление сделками (лидами)
  // (GET/POST /api/partners/[id]/leads покрываются префиксом /api/partners выше)
  '/api/partner-leads/[id]': [
    { type: 'page', value: 'partners', action: 'view', methods: ['GET'] },
    { type: 'page', value: 'partners', action: 'edit', methods: ['PUT'] },
    { type: 'page', value: 'partners', action: 'delete', methods: ['DELETE'] },
  ],

  // 🪵 Серверные логи (страница «Диагностика»): только администратор.
  // ⚠️ Должно идти ПЕРЕД '/api/admin/**' (роль manager), иначе сработает префикс.
  '/api/admin/logs': { type: 'role', value: 'admin' },

  '/api/admin/**': { type: 'role', value: 'manager' },
}

// ============================================
// 4. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ РОУТИНГА
// ============================================

function getPathWithoutQuery(path: string): string {
  return path.split('?')[0] || ''
}

function matchPath(pattern: string, path: string): boolean {
  if (!pattern.includes('**') && !pattern.includes('[')) {
    return path === pattern || path.startsWith(pattern + '/') || path.startsWith(pattern)
  }

  let escaped = pattern.replace(/[-\/\\^$+?.()|{}]/g, '\\$&')
  escaped = escaped.replace(/\[[^\]]+\]/g, '[^/]+')
  escaped = escaped.replace(/\*\*/g, '.*')

  const regex = new RegExp(`^${escaped}$`)
  return regex.test(path)
}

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

// ✅ Исправлено: принимает method и корректно обрабатывает массивы
function getRequirementForPath(path: string, method: string): PathRequirement | null {
  for (const [pattern, requirement] of Object.entries(PROTECTED_PATHS)) {
    if (!matchPath(pattern, path)) continue

    // Если requirement — массив, ищем подходящий по методу
    if (Array.isArray(requirement)) {
      const matched = requirement.find(r => 
        !r.methods || r.methods.includes(method.toUpperCase())
      )
      if (matched) return matched
    } else {
      // Если не массив и нет restrictions по методам — подходит
      if (!requirement.methods || requirement.methods.includes(method.toUpperCase())) {
        return requirement
      }
    }
  }
  return null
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
  // ✅ Исправлено: передаётся method
  const requirement = getRequirementForPath(path, method)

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
