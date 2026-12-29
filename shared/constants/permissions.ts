// shared/constants/permissions.ts
/**
 * 📄 Константы и валидаторы системы прав доступа (ACL)
 *
 * Единый источник истины для:
 * - Slug'ов страниц системы (dashboard, objects, works...)
 * - Действий на страницах (view, create, edit, delete, special)
 * - Каталога разделов (группы, порядок, иконки, описания, критичность)
 *
 * ⚠️ При добавлении новой страницы/action обновлять нужно ТОЛЬКО ЗДЕСЬ.
 * Zod-схемы, типы, UI и серверный резолвер подстроятся автоматически.
 *
 * Импорт:
 *   import { PageSlugSchema, VALID_PAGE_SLUGS, PAGE_LABELS, PAGE_CATALOG } from 'shared/constants/permissions'
 */
import { z } from 'zod'

// ============================================
// 🎯 ZOD-СХЕМЫ (для валидации и type inference)
// ============================================

/**
 * Slug'и страниц системы (используется как enum + type)
 */
export const PageSlugSchema = z.enum([
  'dashboard',     // 📊 Главная
  'objects',       // 🏗️ Объекты
  'boards',        // 📋 Доски задач
  'operations',    // 💰 Операции (приходы + расходы)
  'materials',     // 📦 Чеки
  'works',         // 🔨 Работы
  'daily-work',    // 📅 Подневка
  'contractors',   // 👥 Сотрудники
  'partners',      // 🤝 Партнёры
  'portfolio',     // 📁 Кейсы
  'price',         // 💲 Прайс-лист
  'users',         // 👤 Пользователи (админка)
  'online',        // 🟢 Онлайн-статус (мониторинг)
  'leads',         // 📥 Заявки с сайта (право получать уведомления о заявках)
  'settings',      // ⚙️ Настройки
  'test'           // 🧪 Тест (только admin)
])

/**
 * Действия, которые можно выполнять на странице
 */
export const PageActionSchema = z.enum([
  'view',     // 👁️ Просмотр
  'create',   // ➕ Создание
  'edit',     // ✏️ Редактирование
  'delete',   // 🗑️ Удаление
  'special'   // ⚡ Специфичные бизнес-операции
])

// ============================================
// 📝 ТИПЫ (автоматически из zod)
// ============================================

/** Тип slug'а страницы */
export type PageSlug = z.infer<typeof PageSlugSchema>

/** Тип действия на странице */
export type PageAction = z.infer<typeof PageActionSchema>

// ============================================
// 📦 КОНСТАНТЫ (для UI и итераций)
// ============================================

/** Массив всех slug'ов (удобно для dropdown, циклов) */
export const VALID_PAGE_SLUGS = PageSlugSchema.options

/** Массив всех действий */
export const VALID_PAGE_ACTIONS = PageActionSchema.options

/**
 * Флаги прав (ключи объекта PagePermissions)
 */
export const PERMISSION_FLAGS = [
  'canView',
  'canCreate',
  'canEdit',
  'canDelete',
  'canSpecial'
] as const

export type PermissionFlag = (typeof PERMISSION_FLAGS)[number]

/**
 * Соответствие «действие → флаг прав»
 */
export const PERMISSION_FLAG_BY_ACTION: Record<PageAction, PermissionFlag> = {
  view: 'canView',
  create: 'canCreate',
  edit: 'canEdit',
  delete: 'canDelete',
  special: 'canSpecial'
} as const

/**
 * Соответствие «флаг прав → действие»
 */
export const ACTION_BY_PERMISSION_FLAG: Record<PermissionFlag, PageAction> = {
  canView: 'view',
  canCreate: 'create',
  canEdit: 'edit',
  canDelete: 'delete',
  canSpecial: 'special'
} as const

// ============================================
// 🎨 UI-МЕТАДАННЫЕ (названия, иконки, описания)
// ============================================

/** Русские названия страниц (для меню, заголовков, админки) */
export const PAGE_LABELS: Record<PageSlug, string> = {
  dashboard: 'Главная',
  objects: 'Объекты',
  boards: 'Доски задач',
  operations: 'Операции',
  materials: 'Чеки',
  works: 'Работы',
  'daily-work': 'Подневка',
  contractors: 'Сотрудники',
  partners: 'Партнёры',
  portfolio: 'Кейсы',
  price: 'Прайс-лист',
  users: 'Пользователи',
  online: 'Онлайн',
  leads: 'Заявки с сайта',
  settings: 'Настройки',
  test: 'Тест'
} as const

/** Иконки страниц (Material Design Icons) */
export const PAGE_ICONS: Record<PageSlug, string> = {
  dashboard: 'mdi:view-dashboard',
  objects: 'mdi:office-building',
  boards: 'mdi:clipboard-text-multiple-outline',
  operations: 'mdi:instant-transfer',
  materials: 'mdi:receipt-text-outline',
  works: 'mdi:hammer-wrench',
  'daily-work': 'mdi:calendar-today-outline',
  contractors: 'mdi:account-hard-hat',
  partners: 'mdi:handshake-outline',
  portfolio: 'mdi:briefcase-outline',
  price: 'mdi:format-list-numbered',
  users: 'mdi:account-group',
  online: 'mdi:circle-double',
  leads: 'mdi:inbox-arrow-down-outline',
  settings: 'mdi:cog',
  test: 'mdi:flask-outline'
} as const

/** Описания страниц (используются в seed и синхронизации справочника) */
export const PAGE_DESCRIPTIONS: Record<PageSlug, string> = {
  dashboard: 'Главная страница с обзором',
  objects: 'Управление объектами строительства',
  boards: 'Доски задач: папки, доски, колонки, задачи и подзадачи',
  operations: 'Приходы и расходы по объектам',
  materials: 'Учёт чеков и материалов на объектах',
  works: 'Учёт выполненных работ',
  'daily-work': 'Подневка — ежедневный учёт работ',
  contractors: 'Мастера, рабочие, прорабы, офис',
  partners: 'Партнёры (риелторы, дизайнеры) и их сделки',
  portfolio: 'Кейсы и проекты компании',
  price: 'Цены на работы и услуги (публично + управление)',
  users: 'Управление пользователями системы (админка)',
  online: 'Онлайн-мониторинг статуса пользователей',
  leads: 'Уведомления о новых заявках с сайта (кто получает заявки)',
  settings: 'Настройки системы и прав доступа',
  test: 'Тестовая страница для разработки'
} as const

/** Русские названия действий (для таблиц прав, чекбоксов) */
export const ACTION_LABELS: Record<PageAction, string> = {
  view: 'Просмотр',
  create: 'Создание',
  edit: 'Редактирование',
  delete: 'Удаление',
  special: 'Спец. операции'
} as const

/** Описания действий (для tooltip'ов в админке прав) */
export const ACTION_DESCRIPTIONS: Record<PageAction, string> = {
  view: 'Возможность просматривать данные страницы',
  create: 'Возможность создавать новые записи',
  edit: 'Возможность редактировать существующие записи',
  delete: 'Возможность удалять записи',
  special: 'Спец. операции раздела: приёмка/оплата, пересчёт баланса, изменение порядка и т.п. Конкретика — в подсказке к разделу'
} as const

/**
 * Расшифровка спец. операций по разделам (для подсказок в матрице доступа).
 * Заполнено только для разделов, где PAGE_SUPPORTED_ACTIONS включает 'special'.
 */
export const PAGE_SPECIAL_OPERATIONS: Partial<Record<PageSlug, string>> = {
  objects: 'Приёмка договорённостей и решение по заявкам на объём (подтвердить/отклонить)',
  boards: 'Порядок колонок, задач и подзадач (drag & drop) и отметка выполнения подзадач',
  materials: 'Отметка «чек есть» у материала',
  works: 'Приёмка/отклонение работ и их оплата',
  'daily-work': 'Журнал изменений подневки и управление ставками сотрудников',
  contractors: 'Пересчёт баланса сотрудника',
  price: 'Изменение порядка элементов прайс-листа (страницы, категории, работы)'
} as const

/**
 * Какие действия в принципе поддерживаются страницей
 */
export const PAGE_SUPPORTED_ACTIONS: Record<PageSlug, PageAction[]> = {
  dashboard: ['view'],
  objects: ['view', 'create', 'edit', 'delete', 'special'], // special: приёмка договорённостей и заявки на объём
  boards: ['view', 'create', 'edit', 'delete', 'special'],   // special: перестановка (drag & drop)
  operations: ['view', 'create', 'edit', 'delete'],
  materials: ['view', 'create', 'edit', 'delete', 'special'], // special: отметка «чек есть» (toggle-check)
  works: ['view', 'create', 'edit', 'delete', 'special'],     // special: приёмка/отклонение и оплата работ
  'daily-work': ['view', 'create', 'edit', 'delete', 'special'], // special: журнал изменений и управление ставками
  contractors: ['view', 'create', 'edit', 'delete', 'special'], // special: пересчёт баланса (recalculate-balance)
  partners: ['view', 'create', 'edit', 'delete'],              // смена этапа сделки = обычное редактирование
  portfolio: ['view', 'create', 'edit', 'delete'],
  price: ['view', 'create', 'edit', 'delete', 'special'],     // special: изменение порядка (reorder)
  users: ['view', 'create', 'edit', 'delete'],
  online: ['view'],
  leads: ['view'],                                            // view = получать уведомления о заявках с сайта
  settings: ['view', 'edit'],
  test: ['view']
} as const

// ============================================
// 🌳 КАТАЛОГ РАЗДЕЛОВ (источник истины)
// ============================================

/**
 * Страницы, потеря доступа ко всем действиям на которых критична
 * (требует принудительного отключения пользователей).
 */
export const CRITICAL_PAGES = ['dashboard', 'objects', 'works'] as const

export type CriticalPageSlug = (typeof CRITICAL_PAGES)[number]

/** Подсказка для критичных разделов (иконка ⚠ в матрице доступа) */
export const CRITICAL_PAGE_HINT =
  'Критичный раздел: если отозвать у роли или пользователя все права на него, он будет принудительно отключён от системы'

/** Группы разделов для матрицы доступа */
export const PAGE_GROUP_IDS = ['main', 'objects', 'finance', 'people', 'system'] as const

export type PageGroupId = (typeof PAGE_GROUP_IDS)[number]

export const PAGE_GROUPS: Array<{ id: PageGroupId; label: string; icon: string }> = [
  { id: 'main', label: 'Обзор', icon: 'mdi:view-dashboard-outline' },
  { id: 'objects', label: 'Объекты и работы', icon: 'mdi:office-building-outline' },
  { id: 'finance', label: 'Финансы', icon: 'mdi:cash-multiple' },
  { id: 'people', label: 'Люди и клиенты', icon: 'mdi:account-multiple-outline' },
  { id: 'system', label: 'Система', icon: 'mdi:cog-outline' }
] as const

/** Порядок разделов (совпадает с порядком в меню) */
const PAGE_ORDER: Record<PageSlug, number> = {
  dashboard: 1,
  objects: 2,
  boards: 3,
  operations: 4,
  materials: 5,
  works: 6,
  'daily-work': 7,
  contractors: 8,
  partners: 9,
  portfolio: 10,
  price: 11,
  users: 12,
  online: 13,
  leads: 14,
  settings: 15,
  test: 16
}

/** Группа раздела */
const PAGE_GROUP_BY_SLUG: Record<PageSlug, PageGroupId> = {
  dashboard: 'main',
  objects: 'objects',
  boards: 'objects',
  operations: 'finance',
  materials: 'objects',
  works: 'objects',
  'daily-work': 'objects',
  contractors: 'people',
  partners: 'people',
  portfolio: 'people',
  price: 'finance',
  users: 'system',
  online: 'system',
  leads: 'system',
  settings: 'system',
  test: 'system'
}

/** Запись каталога разделов */
export interface PageCatalogEntry {
  slug: PageSlug
  label: string
  description: string
  icon: string
  group: PageGroupId
  order: number
  actions: PageAction[]
  critical: boolean
  /** Расшифровка спец. операций раздела (null — раздел не поддерживает special) */
  specialHint: string | null
}

/** Каталог разделов (собирается из констант выше — не рассинхронизируется) */
export const PAGE_CATALOG: PageCatalogEntry[] = VALID_PAGE_SLUGS
  .map(slug => ({
    slug,
    label: PAGE_LABELS[slug],
    description: PAGE_DESCRIPTIONS[slug],
    icon: PAGE_ICONS[slug],
    group: PAGE_GROUP_BY_SLUG[slug],
    order: PAGE_ORDER[slug] ?? 99,
    actions: [...PAGE_SUPPORTED_ACTIONS[slug]],
    critical: (CRITICAL_PAGES as readonly string[]).includes(slug),
    specialHint: PAGE_SPECIAL_OPERATIONS[slug] ?? null
  }))
  .sort((a, b) => a.order - b.order)

/** Каталог по slug (O(1) доступ) */
export const PAGE_CATALOG_BY_SLUG: Record<PageSlug, PageCatalogEntry> = PAGE_CATALOG.reduce(
  (acc, entry) => {
    acc[entry.slug] = entry
    return acc
  },
  {} as Record<PageSlug, PageCatalogEntry>
)

/**
 * Получить запись каталога по slug
 */
export function getPageCatalogEntry(slug: PageSlug): PageCatalogEntry {
  return PAGE_CATALOG_BY_SLUG[slug]
}

/**
 * Каталог, сгруппированный по группам (для матрицы доступа)
 */
export function getCatalogGroups(): Array<{
  id: PageGroupId
  label: string
  icon: string
  pages: PageCatalogEntry[]
}> {
  return PAGE_GROUPS.map(group => ({
    ...group,
    pages: PAGE_CATALOG.filter(entry => entry.group === group.id)
  })).filter(group => group.pages.length > 0)
}

/**
 * Проверить, является ли страница критичной
 */
export function isCriticalPage(slug: string): boolean {
  return (CRITICAL_PAGES as readonly string[]).includes(slug)
}

// ============================================
// 🛠️ ХЕЛПЕРЫ
// ============================================

/** Проверить, что строка является валидным slug'ом страницы (type guard) */
export function isValidPageSlug(value: string): value is PageSlug {
  return PageSlugSchema.safeParse(value).success
}

/** Проверить, что строка является валидным действием */
export function isValidPageAction(value: string): value is PageAction {
  return PageActionSchema.safeParse(value).success
}

/** Безопасно распарсить slug (вернёт null если невалидно) */
export function parsePageSlug(value: unknown): PageSlug | null {
  const result = PageSlugSchema.safeParse(value)
  return result.success ? result.data : null
}

/** Безопасно распарсить действие */
export function parsePageAction(value: unknown): PageAction | null {
  const result = PageActionSchema.safeParse(value)
  return result.success ? result.data : null
}

/**
 * Получить список действий, которые в принципе поддерживаются страницей
 */
export function getSupportedActions(pageSlug: PageSlug): PageAction[] {
  return PAGE_SUPPORTED_ACTIONS[pageSlug] ?? ['view']
}

/**
 * Поддерживает ли страница указанное действие
 */
export function pageSupportsAction(pageSlug: PageSlug, action: PageAction): boolean {
  return PAGE_SUPPORTED_ACTIONS[pageSlug]?.includes(action) ?? false
}
