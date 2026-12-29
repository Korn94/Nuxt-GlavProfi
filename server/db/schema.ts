// server/db/schema.ts
import { mysqlTable, serial, varchar, text, decimal, datetime, int, boolean, bigint, index, uniqueIndex, json, type AnyMySqlColumn } from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'
import type { UserSettingsPatch } from 'shared/types/userSettings'
import type { NotificationPayload } from 'shared/types/notifications'
import type { BoardLogFieldChange } from 'shared/types/boardLog'
import type { BoardSettingsPatch } from 'shared/types/boardSettings'

// Таблица пользователей
export const users = mysqlTable('users', {
  id: serial('id').primaryKey(),
  telegramId: int('telegram_id').unique(),
  login: varchar('login', { length: 255 }).unique().notNull(),
  password: varchar('password', { length: 255 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  // 📱 Телефон для входа (и контакт для связи). Канонический РФ-номер: 7XXXXXXXXXX.
  // Заполняется при самостоятельной регистрации партнёра; у остальных может быть null.
  phone: varchar('phone', { length: 20 }),
  role: varchar('role', { 
    length: 50,
    enum: ['admin', 'manager', 'foreman', 'master', 'worker', 'partner']
  }).default('worker').notNull(),
  contractorType: varchar('contractor_type', {
    length: 50,
    enum: ['master', 'worker', 'foreman']
  }),
  contractorId: int('contractor_id'),
  
  // ============================================
  // 🆕 ПОЛЯ ДЛЯ БЕЗОПАСНОСТИ И СТАТУСА (P1.5 + P0.2)
  // ============================================
  isBlocked: boolean('is_blocked').default(false).notNull(), // Флаг блокировки аккаунта
  deletedAt: datetime('deleted_at', { mode: 'string' }), // Soft-delete: если не null, пользователь "удалён"
  lastSeenAt: datetime('last_seen_at', { mode: 'string' }), // Последняя активность (обновляется при disconnect)
  
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  // 🆕 Индексы для новых полей
  blockedIndex: index('users_blocked_idx').on(table.isBlocked),
  lastSeenIndex: index('users_last_seen_idx').on(table.lastSeenAt),
  // 📱 Телефон — уникальный идентификатор для входа (NULL допускается многократно)
  phoneIndex: uniqueIndex('users_phone_uq').on(table.phone),
}))

// Таблица сессий пользователей для отслеживания онлайн-статуса
export const userSessions = mysqlTable('user_sessions', {
  id: serial('id').primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  sessionId: varchar('session_id', { length: 255 }).unique().notNull(),
  status: varchar('status', {
    length: 20,
    enum: ['online', 'afk', 'offline']
  }).default('online').notNull(),
  isActiveTab: boolean('is_active_tab').default(false).notNull(), // Флаг активной вкладки
  tabId: varchar('tab_id', { length: 255 }), // Уникальный ID вкладки
  currentPath: varchar('current_path', { length: 500 }), // Текущий путь страницы
  lastActivity: datetime('last_activity', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  startedAt: datetime('started_at', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  endedAt: datetime('ended_at', { mode: 'string' }),
  ipAddress: varchar('ip_address', { length: 45 }), // IPv6 максимум 45 символов
  userAgent: text('user_agent'),
  createdAt: datetime('created_at', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>()
}, (table) => ({
  userIndex: index('user_idx').on(table.userId),
  statusIndex: index('status_idx').on(table.status),
  lastActivityIndex: index('last_activity_idx').on(table.lastActivity),
  activeStatusLifeIndex: index('active_status_life_idx').on(table.status, table.lastActivity), // Композитный для getOnlineUsers(): status IN (online,afk) + окно по lastActivity
  activeTabIndex: index('active_tab_idx').on(table.userId, table.isActiveTab), // Быстрый поиск активной вкладки пользователя
  tabIdIndex: index('tab_id_idx').on(table.tabId) // Поиск по ID вкладки
}))

// ============================================
// ОРГАНИЗАЦИИ (группы объектов одного клиента)
// ============================================
// Один объект принадлежит максимум одной организации (objects.group_id).
// Организация может существовать без объектов — удаляется только вручную.
export const objectGroups = mysqlTable('object_groups', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  contactPerson: varchar('contact_person', { length: 255 }),
  phone: varchar('phone', { length: 50 }),
  email: varchar('email', { length: 255 }),
  inn: varchar('inn', { length: 20 }),
  comment: text('comment'),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  nameIndex: index('object_groups_name_idx').on(table.name)
}))

// Таблица объектов
export const objects = mysqlTable('objects', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  status: varchar('status', {
    length: 50,
    enum: ['active', 'waiting', 'completed', 'canceled']
  }).default('active').notNull(),

  address: text('address'), // Адрес объекта
  comment: text('comment'),
  startDate: datetime('start_date', { mode: 'string' }), // Дата начала (можно хранить как DATE или DATETIME)
  plannedEndDate: datetime('planned_end_date', { mode: 'string' }), // Плановая дата завершения
  completedDate: datetime('completed_date', { mode: 'string' }), // Фактическая дата завершения
  statusDate: datetime('status_date', { mode: 'string' }), // Автоматическое присвоение даты при нажатии на кнопку изменения статуса
  source: varchar('source', {
    length: 50,
    enum: [
      'Avito',
      'Сарафанка',
      'Сайт',
      'Сайт + Директ',
      'Вновь обратившийся',
      'Прочее'
    ]
  }), // Источник объекта

  totalWorks: decimal('total_works', { precision: 10, scale: 2 }).default('0.00').notNull(),
  totalIncome: decimal('total_income', { precision: 10, scale: 2 }).default('0.00').notNull(),
  profit: decimal('profit', { precision: 10, scale: 2 }).default('0.00').notNull(),
  totalBalance: decimal('total_balance', { precision: 10, scale: 2 }).default('0.00').notNull(),
  foremanId: int('foreman_id'),

  // Организация (клиент), к которой относится объект.
  // NULL — объект не объединён; при удалении организации объект остаётся.
  groupId: bigint('group_id', { mode: 'number', unsigned: true })
    .references(() => objectGroups.id, { onDelete: 'set null' }),

  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
}, (table) => ({
  groupIndex: index('objects_group_idx').on(table.groupId)
}))

// ============================================
// 🧾 СЧЕТА НА ОПЛАТУ (модуль «Счета» в кабинете)
// ============================================
// Отдельный модуль от `object_invoices` (лёгкий чек-лист счетов по объекту).
// Здесь — полноценный счёт на оплату: номер, дата, снимок реквизитов
// поставщика/банка/покупателя, позиции, НДС, назначение платежа и статус.
// Связь с объектом опциональна (objectId + syncWithObject).

export const invoices = mysqlTable('invoices', {
  id: serial('id').primaryKey(),

  // Номер в формате ДДММГГ/N (161226/1) и дата счёта
  number: varchar('number', { length: 50 }).notNull(),
  invoiceDate: datetime('invoice_date', { mode: 'string' }).notNull(),

  // Статус: черновик → выставлен → отправлен → оплачен / отменён
  status: varchar('status', {
    length: 20,
    enum: ['draft', 'issued', 'sent', 'paid', 'cancelled']
  }).default('draft').notNull(),
  statusDate: datetime('status_date', { mode: 'string' }),
  paidAt: datetime('paid_at', { mode: 'string' }),

  // Поставщик (снимок реквизитов на момент выставления)
  sellerKey: varchar('seller_key', { length: 20 }).notNull(),
  sellerName: varchar('seller_name', { length: 500 }).notNull(),
  sellerFullName: varchar('seller_full_name', { length: 1000 }),
  sellerInn: varchar('seller_inn', { length: 12 }),
  sellerKpp: varchar('seller_kpp', { length: 9 }),
  sellerOgrn: varchar('seller_ogrn', { length: 15 }),
  sellerOgrnLabel: varchar('seller_ogrn_label', { length: 20 }),
  sellerAddress: text('seller_address'),
  sellerSignaturePost: varchar('seller_signature_post', { length: 255 }),
  sellerSignatory: varchar('seller_signatory', { length: 255 }),

  // Банк поставщика (снимок реквизитов)
  bankKey: varchar('bank_key', { length: 30 }),
  bankName: varchar('bank_name', { length: 255 }),
  bankBik: varchar('bank_bik', { length: 9 }),
  bankAccount: varchar('bank_account', { length: 20 }),
  bankCorrAccount: varchar('bank_corr_account', { length: 20 }),
  // Показывать корр. счёт в печатной форме (нужен редко — по умолчанию скрыт).
  // В QR-код корр. счёт попадает всегда: он обязателен для СТ QR.
  showCorrAccount: boolean('show_corr_account').default(false).notNull(),

  // Покупатель
  buyerName: varchar('buyer_name', { length: 500 }).notNull(),
  buyerFullName: varchar('buyer_full_name', { length: 1000 }),
  buyerInn: varchar('buyer_inn', { length: 12 }),
  buyerKpp: varchar('buyer_kpp', { length: 9 }),
  buyerOgrn: varchar('buyer_ogrn', { length: 15 }),
  buyerType: varchar('buyer_type', { length: 20 }),
  buyerAddress: text('buyer_address'),
  buyerStatus: varchar('buyer_status', { length: 30 }),

  // Суммы (цены позиций без НДС, НДС начисляется сверху)
  subtotal: decimal('subtotal', { precision: 12, scale: 2 }).default('0.00').notNull(),
  vatEnabled: boolean('vat_enabled').default(false).notNull(),
  vatRate: decimal('vat_rate', { precision: 5, scale: 2 }).default('20.00').notNull(),
  vatAmount: decimal('vat_amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
  total: decimal('total', { precision: 12, scale: 2 }).default('0.00').notNull(),

  // Назначение платежа
  purposeKind: varchar('purpose_kind', {
    length: 20,
    enum: ['advance', 'intermediate', 'final', 'other']
  }).default('other').notNull(),
  paymentPurpose: text('payment_purpose'),
  contractNumber: varchar('contract_number', { length: 100 }),
  contractDate: datetime('contract_date', { mode: 'string' }),
  comment: text('comment'),

  // Связь с объектом (опционально). Синхронизация — строка в object_invoices.
  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .references(() => objects.id, { onDelete: 'set null' }),
  syncWithObject: boolean('sync_with_object').default(false).notNull(),

  createdBy: int('created_by'),
  // Даты — строки локального времени ('YYYY-MM-DD HH:MM:SS'), как statusDate/paidAt
  createdAt: datetime('created_at', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime('updated_at', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull()
}, (table) => ({
  numberUnique: uniqueIndex('invoices_number_unique').on(table.number),
  statusIndex: index('invoices_status_idx').on(table.status),
  dateIndex: index('invoices_date_idx').on(table.invoiceDate),
  objectIndex: index('invoices_object_idx').on(table.objectId)
}))

// Позиции счёта
export const invoiceItems = mysqlTable('invoice_items', {
  id: serial('id').primaryKey(),
  invoiceId: bigint('invoice_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => invoices.id, { onDelete: 'cascade' }),
  order: int('order').default(0).notNull(),
  name: varchar('name', { length: 1000 }).notNull(),
  unit: varchar('unit', { length: 50 }),
  quantity: decimal('quantity', { precision: 12, scale: 3 }).default('1.000').notNull(),
  unitPrice: decimal('unit_price', { precision: 12, scale: 2 }).default('0.00').notNull(),
  amount: decimal('amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
  // Заголовок раздела: строка-подпись в списке позиций (суммы и нумерацию не затрагивает)
  isHeading: boolean('is_heading').default(false).notNull()
}, (table) => ({
  invoiceIndex: index('invoice_items_invoice_idx').on(table.invoiceId)
}))

// Договора
export const objectContracts = mysqlTable('object_contracts', {
  id: serial('id').primaryKey(),

  // Связь с объектом
  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => objects.id),

  type: varchar('type', {
    length: 20,
    enum: [
      'unassigned',  // Не выбрано (по умолчанию)
      'none',    // Договор не нужен
      'edo',     // ЭДО
      'paper',   // Бумажный
      'invoice'  // Счёт-договор
    ]
  }).default('unassigned'), // по умолчанию NULL

  // Статус
  status: varchar('status', {
    length: 20,
    enum: [
      'prepared',     // Подготовлен
      'sent',         // Отправлен клиенту
      'awaiting',     // Ожидает подписи
      'signed',       // Подписан
      'cancelled'     // Отменён
    ]
  }).default('prepared').notNull(),

  // Номер и дата договора (подставляются в счёт: «Договор № … от …»)
  number: varchar('number', { length: 100 }),
  date: datetime('date', { mode: 'string' }),

  // Дата изменения статуса
  statusDate: datetime('status_date', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),

  // Комментарий (например, кто отправил, номер, ссылка на PDF)
  comment: text('comment'),

  // Дата создания
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
}, (table) => ({
  objectIndex: index('object_idx').on(table.objectId),
  statusIndex: index('status_idx').on(table.status)
}))

// Приложения - Смета
export const objectBudget = mysqlTable('object_budget', {
  id: serial('id').primaryKey(),

  // Привязка к объекту
  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => objects.id),

  // Название: "Основная смета", "Утепление пола", "Электрика по потолку" и т.п.
  name: varchar('name', { length: 255 }).notNull(),

  // Сумма (в рублях)
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),

  // Комментарий (опционально)
  comment: text('comment'),

  // Порядок отображения (чтобы первая была "основная")
  order: int('order').default(0),

  // Ход работ
  workProgress: varchar('work_progress', {
    length: 20,
    enum: [
      'queued',     // На очереди
      'in_progress',// В работе
      'completed',  // Выполнено
      'cancelled'   // Отменено
    ]
  }).default('queued').notNull(),

  // Статус акта
  actStatus: varchar('act_status', {
    length: 20,
    enum: [
      'none',        // Не применимо / ещё не нужно
      'required',    // Нужно сделать (после "Выполнено")
      'awaiting',    // Ждёт подписи
      'signed'       // Подписан
    ]
  }).default('none').notNull(),

  // Дата создания
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
}, (table) => ({
  // Индекс для быстрого поиска по объекту
  objectIndex: index('object_idx').on(table.objectId),
  // Составной индекс: объект + порядок
  orderIndex: index('order_idx').on(table.objectId, table.order)
}))

// Акты
export const objectActs = mysqlTable('object_acts', {
  id: serial('id').primaryKey(),

  // Привязка к объекту
  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => objects.id),

  // Название акта (например, "Акт №1", "Промежуточный акт", "Закрывающий")
  name: varchar('name', { length: 255 }).notNull(),

  // Сумма (может совпадать с суммой выбранных позиций)
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),

  // Комментарий
  comment: text('comment'),

  // Статус документа
  status: varchar('status', {
    length: 20,
    enum: [
      'prepared',   // Подготовлен
      'awaiting',   // Ждёт подписи
      'signed'      // Подписан
    ]
  }).default('prepared').notNull(),

  // Дата изменения статуса
  statusDate: datetime('status_date', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),

  // Порядок отображения
  order: int('order').default(0),

  // Дата создания
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
}, (table) => ({
  objectIndex: index('object_idx').on(table.objectId),
  statusIndex: index('status_idx').on(table.status),
  orderIndex: index('order_idx').on(table.objectId, table.order)
}))

// Счета
export const objectInvoices = mysqlTable('object_invoices', {
  id: serial('id').primaryKey(),

  // Привязка к объекту
  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => objects.id),

  // Название счёта (например, "Аванс", "Закрывающий", "Доп. работа по электрике")
  name: varchar('name', { length: 255 }).notNull(),

  // Сумма (совпадает с coming.amount, но не связана напрямую)
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),

  // Комментарий
  comment: text('comment'),

  // Статус документа
  status: varchar('status', {
    length: 20,
    enum: [
      'prepared',   // Подготовлен
      'sent',       // Отправлен
      'paid'        // Оплачен
    ]
  }).default('prepared').notNull(),

  // Дата изменения статуса
  statusDate: datetime('status_date', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),

  // Подтип (для фильтрации)
  subtype: varchar('subtype', {
    length: 20,
    enum: [
      'advance',
      'intermediate',
      'final',
      'additional'
    ]
  }),

  // Порядок отображения
  order: int('order').default(0),

  // Связь с полноценным счётом из модуля «Счета» (если строка создана синхронизацией).
  // NULL — обычная ручная запись чек-листа объекта.
  invoiceId: bigint('invoice_id', { mode: 'number', unsigned: true })
    .references(() => invoices.id, { onDelete: 'set null' }),

  // Дата создания
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
}, (table) => ({
  objectIndex: index('object_idx').on(table.objectId),
  statusIndex: index('status_idx').on(table.status),
  orderIndex: index('order_idx').on(table.objectId, table.order),
  invoiceIndex: index('object_invoices_invoice_idx').on(table.invoiceId)
}))

// Таблица материалов
export const materials = mysqlTable('materials', {
  id: serial('id').primaryKey(),
  amount: decimal('amount', { precision: 10, scale: 2 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  comment: text('comment'),
  objectId: int('object_id').notNull(),
  hasReceipt: boolean('has_receipt').default(false),
  type: varchar('type', {
    length: 50,
    enum: ['incoming', 'outgoing']
  }).default('incoming').notNull(),
  operationDate: datetime('operation_date').default(sql`CURRENT_TIMESTAMP`),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
})

// Таблица приходов
export const comings = mysqlTable('comings', {
  id: serial('id').primaryKey(),
  amount: decimal('amount', { precision: 10, scale: 2 }).default('0.00').notNull(),
  comment: text('comment'),
  operationDate: datetime('operation_date').default(sql`CURRENT_TIMESTAMP`),
  objectId: int('object_id').notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
})

// Таблица расходов
export const expenses = mysqlTable('expenses', {
  id: serial('id').primaryKey(),
  amount: decimal('amount', { precision: 10, scale: 2 }).default('0.00').notNull(),
  comment: text('comment'),
  contractorId: int('contractor_id'),
  contractorType: varchar('contractor_type', {
    length: 50,
    enum: ['master', 'worker', 'foreman', 'office', 'subcontractor']
  }),
  expenseType: varchar('expense_type', {
    length: 50,
    enum: ['Работа', 'Налог', 'Зарплата', 'Реклама', 'Кредит', 'Топливо', 'ГлавПрофи']
  }).default('Работа'),
  paymentDate: datetime('payment_date').default(sql`CURRENT_TIMESTAMP`),
  operationDate: datetime('operation_date').default(sql`CURRENT_TIMESTAMP`),
  objectId: int('object_id'),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
})

// Таблица работ
export const works = mysqlTable('works', {
  id: serial('id').primaryKey(),
  workerAmount: decimal('worker_amount', { precision: 10, scale: 2 }).default('0.00').notNull(),    // Сумма работ (мастеру)
  comment: text('comment'),
  contractorId: int('contractor_id').notNull(),                                                  // ID контрагента (мастер/рабочий)
  contractorType: varchar('contractor_type', {                                                   // Тип контрагента
    length: 50,
    enum: ['master', 'worker', 'subcontractor']
  }).notNull(),
  workTypes: varchar('work_types', {                                                            // Вид работы
    length: 50,
    enum: [
      'Отделка', 'Электрика', 'Плитка', 'Сантехника', 'Перегородки ГКЛ', 'Потолок',
      'Сварка', 'Бетонные работы', 'Кровля', 'Фасад', 'Перегородки Камень',
      'Демонтаж', 'Мусор', 'Разнорабочий', 'Смежники', 'Подневка', 'Прочее'
    ]
  }).default('Прочее'),
  workSource: varchar('work_source', { 
    length: 20, 
    enum: ['daily', 'volume'] 
  }).default('volume').notNull(),
  foremanId: int('foreman_id'),                                                                 // Ссылка на прораба
  accepted: boolean('accepted').default(false),                                                 // Принята ли работа заказчиком
  acceptedDate: datetime('accepted_date'),                                                     // Дата принятия
  rejectedReason: text('rejected_reason'),                                                      // Причина отклонения
  paid: boolean('paid').default(false),                                                         // Оплачена ли работа
  paymentDate: datetime('payment_date').default(sql`CURRENT_TIMESTAMP`),                        // Дата оплаты
  operationDate: datetime('operation_date').default(sql`CURRENT_TIMESTAMP`),                     // Дата создания работы
  objectId: int('object_id').notNull(),                                                        // Ссылка на объект
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),                            // Дата создания записи
  updatedAt: datetime('updated_at') .default(sql`CURRENT_TIMESTAMP`) .notNull() .$type<Date>()
})

// ============================================
// Договорённости с рабочими/мастерами
// ============================================

export const workAgreements = mysqlTable('work_agreements', {
  id: serial('id').primaryKey(),

  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => objects.id, { onDelete: 'cascade' }),

  title: varchar('title', { length: 255 }).notNull(),

  workType: varchar('work_type', {
    length: 50,
    enum: [
      'Отделка',
      'Электрика',
      'Плитка',
      'Сантехника',
      'Перегородки ГКЛ',
      'Потолок',
      'Сварка',
      'Бетонные работы',
      'Кровля',
      'Фасад',
      'Перегородки Камень',
      'Демонтаж',
      'Мусор',
      'Разнорабочий',
      'Смежники',
      'Подневка',
      'Прочее'
    ]
  }).default('Прочее').notNull(),

  volume: decimal('volume', { precision: 12, scale: 3 }), // NULL — для прайс-карточек (unitPriceOnly) объём не задан

  unit: varchar('unit', {
    length: 20,
    enum: [
      'm2',
      'm3',
      'm',
      'pcs',
      'hour',
      'shift',
      'service',
      'custom'
    ]
  }).default('m2').notNull(),

  unitCustom: varchar('unit_custom', { length: 50 }),

  priceMode: varchar('price_mode', {
    length: 10,
    enum: ['unit', 'fixed']
  }).default('unit').notNull(),

  // Галочка типа карточки: «просто цена за 1 ед.» (прайс) — объём укажет исполнитель.
  // true → volume = NULL, agreedAmount = 0; исполнитель предлагает объём (создаётся дубль
  // со статусом 'pending_review'), админ подтверждает/отклоняет.
  unitPriceOnly: boolean('unit_price_only').default(false).notNull(),

  // Связь дубля-заявки с оригинальной прайс-карточкой (при удалении прайса — ссылка гаснет).
  // Явный тип AnyMySqlColumn разрывает цикл вывода типов (self-reference в инициализаторе).
  parentAgreementId: bigint('parent_agreement_id', { mode: 'number', unsigned: true })
    .references((): AnyMySqlColumn => workAgreements.id, { onDelete: 'set null' }),

  // Причина отклонения заявки (статус 'rejected'), видна исполнителю
  rejectionReason: text('rejection_reason'),

  unitPrice: decimal('unit_price', { precision: 12, scale: 2 }),

  fixedTotal: decimal('fixed_total', { precision: 12, scale: 2 }),

  agreedAmount: decimal('agreed_amount', { precision: 12, scale: 2 }).notNull(),

  acceptedVolume: decimal('accepted_volume', { precision: 12, scale: 3 })
    .default('0.000')
    .notNull(),

  acceptedAmount: decimal('accepted_amount', { precision: 12, scale: 2 })
    .default('0.00')
    .notNull(),

  contractorType: varchar('contractor_type', {
    length: 20,
    enum: ['master', 'worker', 'subcontractor']
  }),

  contractorId: int('contractor_id'),

  foremanId: int('foreman_id'),

  publicComment: text('public_comment'),

  adminComment: text('admin_comment'),

  status: varchar('status', {
    length: 20,
    enum: ['active', 'pending_review', 'rejected', 'cancelled']
  }).default('active').notNull(),

  createdBy: bigint('created_by', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),

  updatedBy: bigint('updated_by', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),

  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),

  updatedAt: datetime('updated_at')
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<Date>()
}, (table) => ({
  objectIndex: index('work_agreements_object_idx').on(table.objectId),
  contractorIndex: index('work_agreements_contractor_idx').on(table.contractorType, table.contractorId),
  statusIndex: index('work_agreements_status_idx').on(table.status)
}))

// ============================================
// Приёмки по договорённостям
// ============================================

export const workAgreementAcceptances = mysqlTable('work_agreement_acceptances', {
  id: serial('id').primaryKey(),

  agreementId: bigint('agreement_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => workAgreements.id, { onDelete: 'cascade' }),

  workId: bigint('work_id', { mode: 'number', unsigned: true })
    .references(() => works.id, { onDelete: 'set null' }),

  acceptedVolume: decimal('accepted_volume', { precision: 12, scale: 3 }).notNull(),

  acceptedAmount: decimal('accepted_amount', { precision: 12, scale: 2 }).notNull(),

  contractorType: varchar('contractor_type', {
    length: 20,
    enum: ['master', 'worker', 'subcontractor']
  }).notNull(),

  contractorId: int('contractor_id').notNull(),

  comment: text('comment'),

  createdBy: bigint('created_by', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),

  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`)
}, (table) => ({
  agreementIndex: index('work_agreement_acceptances_agreement_idx').on(table.agreementId),
  workIndex: index('work_agreement_acceptances_work_idx').on(table.workId)
}))

// Таблица мастеров
export const masters = mysqlTable('masters', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 255 }),
  comment: text('comment'),
  balance: decimal('balance', { precision: 10, scale: 2 }).default('0.00').notNull(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }), // Опциональная связь
  dailyRate: decimal('daily_rate', { precision: 10, scale: 2 }).default('0.00').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// Таблица рабочих
export const workers = mysqlTable('workers', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 255 }),
  comment: text('comment'),
  balance: decimal('balance', { precision: 10, scale: 2 }).default('0.00').notNull(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }), // Опциональная связь
  dailyRate: decimal('daily_rate', { precision: 10, scale: 2 }).default('0.00').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// Таблица прорабов
export const foremans = mysqlTable('foremans', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 255 }),
  comment: text('comment'),
  balance: decimal('balance', { precision: 10, scale: 2 }).default('0.00').notNull(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }), // Опциональная связь
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

export const offices = mysqlTable('offices', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 255 }),
  comment: text('comment'),
  balance: decimal('balance', { precision: 10, scale: 2 }).default('0.00').notNull(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }), // Опциональная связь
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// ============================================
// ПОДРЯДЧИКИ (субподряд)
// ============================================
// Отдельный вид контрагента: работает как мастер (назначение на работы,
// подневка, выплаты на баланс), но в карточке хранит реквизиты юрлица/ИП
// для внешней бухгалтерии (ИНН, КПП, ОГРН, банк, подписант).
export const subcontractors = mysqlTable('subcontractors', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 255 }),
  email: varchar('email', { length: 255 }),
  comment: text('comment'),
  balance: decimal('balance', { precision: 10, scale: 2 }).default('0.00').notNull(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }), // Опциональная связь (кабинет подрядчика — отдельная задача)
  dailyRate: decimal('daily_rate', { precision: 10, scale: 2 }).default('0.00').notNull(),
  isActive: boolean('is_active').default(true).notNull(),

  // ── Реквизиты юрлица/ИП (для внешней бухгалтерии) ───────────────────
  legalForm: varchar('legal_form', {
    length: 20,
    enum: ['ooo', 'ip', 'self_employed', 'individual', 'other']
  }),
  fullName: varchar('full_name', { length: 1000 }), // Полное наименование
  inn: varchar('inn', { length: 12 }), // ИНН (10/12 цифр)
  kpp: varchar('kpp', { length: 9 }), // КПП
  ogrn: varchar('ogrn', { length: 15 }), // ОГРН/ОГРНИП
  legalAddress: text('legal_address'), // Юридический адрес
  signatoryPost: varchar('signatory_post', { length: 255 }), // Должность подписанта
  signatoryName: varchar('signatory_name', { length: 255 }), // ФИО подписанта
  bankName: varchar('bank_name', { length: 255 }), // Наименование банка
  bankBik: varchar('bank_bik', { length: 9 }), // БИК
  bankAccount: varchar('bank_account', { length: 20 }), // Расчётный счёт
  bankCorrAccount: varchar('bank_corr_account', { length: 20 }), // Корр. счёт

  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  innIndex: index('subcontractors_inn_idx').on(table.inn),
  activeIndex: index('subcontractors_active_idx').on(table.isActive)
}))

// Договора субподряда, привязанные к объектам.
// Пока только таблица (минимум полей); внедрение в карточку объекта — отдельная задача.
export const subcontractAgreements = mysqlTable('subcontract_agreements', {
  id: serial('id').primaryKey(),

  subcontractorId: bigint('subcontractor_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => subcontractors.id, { onDelete: 'cascade' }),

  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => objects.id, { onDelete: 'cascade' }),

  number: varchar('number', { length: 100 }), // Номер договора
  agreementDate: datetime('agreement_date', { mode: 'string' }), // Дата договора
  subject: text('subject'), // Предмет договора (объём работ)
  amount: decimal('amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
  status: varchar('status', {
    length: 20,
    enum: ['draft', 'active', 'completed', 'cancelled']
  }).default('draft').notNull(),
  comment: text('comment'),

  createdBy: bigint('created_by', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),

  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  subcontractorIndex: index('subcontract_agreements_subcontractor_idx').on(table.subcontractorId),
  objectIndex: index('subcontract_agreements_object_idx').on(table.objectId),
  statusIndex: index('subcontract_agreements_status_idx').on(table.status)
}))

// Истории списаний по зарплате
export const salaryDeductions = mysqlTable('salary_deductions', {
  id: serial('id').primaryKey(),
  contractorId: int('contractor_id').notNull(), // ID контрагента
  contractorType: varchar('contractor_type', { // Тип контрагента
    length: 50,
    enum: ['master', 'worker', 'foreman', 'office', 'subcontractor']
  }).notNull(),
  amount: decimal('amount', { precision: 10, scale: 2 }).notNull(), // Сумма списания
  deductionDate: datetime('deduction_date').default(sql`CURRENT_TIMESTAMP`), // Дата списания
  status: varchar('status', { // Статус: 'completed', 'failed', 'skipped'
    length: 20,
    enum: ['pending', 'completed', 'failed', 'skipped']
  }).default('pending'),
  month: int('month').notNull(), // Месяц списания (1-12)
  year: int('year').notNull(), // Год списания
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`)
});

// Прайс лист
// 1. Страницы (Отделка, Сантехника, Электромонтаж)
export const pricePages = mysqlTable('price_pages', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(), // "Пол", "Стены"
  slug: varchar('slug', { length: 50 }).unique().notNull(), // "floor", "walls"
  metaTitle: varchar('meta_title', { length: 255 }), // Заголовок для SEO
  metaDescription: text('meta_description'),        // Описание для SEO
  metaKeywords: text('meta_keywords'),             // Ключевые слова
  order: int('order').default(0),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// 2. Категории (Подготовка основания, Монтаж напольных покрытий)
export const priceCategories = mysqlTable('price_categories', {
  id: serial('id').primaryKey(),
  pageId: bigint('page_id', { mode: 'number', unsigned: true }).notNull().references(() => pricePages.id, { onDelete: 'cascade' }), // Ссылка на страницу
  name: varchar('name', { length: 255 }).notNull(), // "Подготовка основания"
  order: int('order').default(0),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// 3. Подкатегории (Демонтаж старого покрытия, Удаление старой стяжки)
export const priceSubCategories = mysqlTable('price_sub_categories', {
  id: serial('id').primaryKey(),
  categoryId: bigint('category_id', { mode: 'number', unsigned: true }).notNull().references(() => priceCategories.id, { onDelete: 'cascade' }), // Ссылка на категорию
  name: varchar('name', { length: 255 }).notNull(), // "Демонтаж старого покрытия"
  order: int('order').default(0),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// 4. Работы (Демонтаж ламината, Демонтаж линолеума)
export const priceItems = mysqlTable('price_items', {
  id: serial('id').primaryKey(),
  subCategoryId: bigint('sub_category_id', { mode: 'number', unsigned: true }).notNull().references(() => priceSubCategories.id, { onDelete: 'cascade' }), // Ссылка на подкатегорию
  name: varchar('name', { length: 255 }).notNull(), // "Демонтаж ламината"
  unit: varchar('unit', { length: 50 }).notNull(), // "м²", "пог.м"
  price: decimal('price', { precision: 10, scale: 2 }).notNull(), // 1200.00
  order: int('order').default(0),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// 5. Расшифровка работ (Разборка ламината, Удаление подложки)
export const priceItemDetails = mysqlTable('price_item_details', {
  id: serial('id').primaryKey(),
  itemId: bigint('item_id', { mode: 'number', unsigned: true }).notNull().references(() => priceItems.id, { onDelete: 'cascade' }), // Ссылка на работу
  name: varchar('name', { length: 255 }).notNull(), // "Разборка ламината"
  unit: varchar('unit', { length: 50 }).notNull(), // "м²"
  price: decimal('price', { precision: 10, scale: 2 }).notNull(), // 300.00
  order: int('order').default(0),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// 6. Доп. работы (Покраска в 1 слой)
export const priceAdditionalItems = mysqlTable('price_additional_items', {
  id: serial('id').primaryKey(),
  itemId: bigint('item_id', { mode: 'number', unsigned: true }).notNull().references(() => priceItems.id, { onDelete: 'cascade' }), // Ссылка на работу
  label: varchar('label', { length: 255 }), // "Подготовка"
  dopwork: varchar('dopwork', { length: 255 }).notNull(), // "Покраска в 1 слой"
  unit: varchar('unit', { length: 50 }).notNull(), // "м²"
  price: decimal('price', { precision: 10, scale: 2 }).notNull(), // 250.00
  order: int('order').default(0),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
})

// Данных о кейсах 
export const portfolioCases = mysqlTable('portfolio_cases', {
  id: serial('id').primaryKey(),
  isPublished: boolean('is_published').default(true), // Опубликован ли кейс
  title: varchar('title', { length: 255 }).notNull(), // Название кейса
  slug: varchar('slug', { length: 255 }).unique().notNull(), // URL-friendly версия названия
  category: varchar('category', {
    length: 50,
    enum: ['Кафе', 'Магазины', 'Клиники', 'Банки', 'Фитнес', 'Салоны', 'Офисы', 'Производственные',  'Фасады и Кровля', 'Прочее']
  }).notNull(),
  address: text('address').notNull(), // Краткое описание для объекта
  objectDescription: text('object_description').notNull(), // Краткое описание для объекта
  shortObject: text('short_object').notNull(), // Краткое описание для карточки
  space: decimal('space', { precision: 10, scale: 0 }).notNull(), // Площадь в м²
  duration: varchar('duration', { length: 50 }).notNull(), // Срок выполнения
  people: varchar('people', { length: 50 }).notNull(), // Количество людей
  shortDescription: text('short_description').notNull(), // Краткое описание для здания
  fullDescription: text('full_description'), // Полное описание для страницы кейса
  result: text('result'), // Описание результата
  metaTitle: varchar('meta_title', { length: 255 }), // Заголовок для SEO
  metaDescription: text('meta_description'), // Для SEO
  metaKeywords: text('meta_keywords'), // Для SEO
  order: int('order').default(0), // Порядок отображения
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull()
}, (table) => ({
  slugIndex: index('slug_index').on(table.slug),
  categoryIndex: index('category_index').on(table.category)
}))

// Хранения изображений кейсов
export const portfolioImages = mysqlTable('portfolio_images', {
  id: serial('id').primaryKey(),
  caseId: bigint('case_id', { mode: 'number', unsigned: true }).notNull().references(() => portfolioCases.id),
  url: varchar('url', { length: 255 }).notNull(), // Путь к изображению (например, '/uploads/ddx.jpg')
  type: varchar('type', { 
    length: 50,
    enum: ['main', 'thumbnail', 'gallery', 'before', 'after'] 
  }).notNull(), // Тип изображения
  pairGroup: varchar('pair_group', { length: 50 }), // Поле для группировки по парам фото "до" и "после"
  caption: varchar('caption', { length: 255 }), // Подпись к изображению
  alt: varchar('alt', { length: 255 }), // Альтернативный текст для изображения
  order: int('order').default(0) // Порядок отображения
}, (table) => ({
  caseIdIndex: index('case_id_index').on(table.caseId)
}))

// Хранения данных о видах работ для объектов
export const portfoCaseWorks = mysqlTable('portfolio_case_works', {
  id: serial('id').primaryKey(),
  caseId: bigint('case_id', { mode: 'number', unsigned: true }).notNull().references(() => portfolioCases.id),
  workType: varchar('work_type', { length: 100 }).notNull(),
  value: varchar('value', { length: 100 }).notNull(),
  order: int('order').default(0)
}, (table) => ({
  caseIdIndex: index('case_id_index').on(table.caseId)
}))

// ============================================
// BOARDS FOLDERS - ПАПКИ ДЛЯ ГРУППИРОВКИ ДОСОК
// ============================================
export const boardFolders = mysqlTable('board_folders', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  category: varchar('category', {
    length: 20,
    enum: ['objects', 'general']
  }).default('general').notNull(),
  order: int('order').default(0).notNull(),
  createdBy: bigint('created_by', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  orderIndex: index('order_idx').on(table.order),
  nameIndex: index('name_idx').on(table.name),
  categoryIndex: index('category_idx').on(table.category)
}))

// ============================================
// BOARDS MODULE - ДОСКА ЗАДАЧ
// ============================================

// 1. Доски задач
export const boards = mysqlTable('boards', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .references(() => objects.id, { onDelete: 'cascade' }),
  folderId: bigint('folder_id', { mode: 'number', unsigned: true })
    .notNull() // ✅ ОБЯЗАТЕЛЬНОЕ ПОЛЕ (было .references(..., { onDelete: 'set null' }))
    .references(() => boardFolders.id, { onDelete: 'cascade' }), // ✅ CASCADE при удалении папки
  // ⚙️ Индивидуальные настройки доски: sparse JSON (только отличия от дефолтов).
  // Сейчас — заглушки (уведомления, подписки, поведение доски). NULL = дефолты.
  // Реестр: shared/types/boardSettings.ts, shared/constants/boardSettings.ts,
  // shared/utils/boardSettings.ts (новая настройка = правка реестра, БЕЗ миграции БД).
  settings: json('settings').$type<BoardSettingsPatch>(),
  order: int('order').default(0).notNull(),
  createdBy: bigint('created_by', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  objectIndex: index('object_idx').on(table.objectId),
  folderIndex: index('folder_idx').on(table.folderId),
  orderIndex: index('board_order_idx').on(table.folderId, table.order)
}))

export const boardColumns = mysqlTable('board_columns', {
  id: serial('id').primaryKey(),
  boardId: bigint('board_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boards.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  /** Тип колонки: начальная / в работе / завершающая (по нему считаются открытые/завершённые задачи) */
  kind: varchar('kind', {
    length: 20,
    enum: ['todo', 'doing', 'done']
  }).default('todo').notNull(),
  order: int('order').default(0).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  boardIndex: index('board_columns_board_idx').on(table.boardId),
  orderIndex: index('board_columns_order_idx').on(table.boardId, table.order)
}))

// 2. Основные задачи
export const boardsTasks = mysqlTable('boards_tasks', {
  id: serial('id').primaryKey(),
  boardId: bigint('board_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boards.id, { onDelete: 'cascade' }), // Ссылка на доску
  title: varchar('title', { length: 255 }).notNull(), // Название задачи
  description: text('description'), // Описание задачи
  columnId: bigint('column_id', { mode: 'number', unsigned: true })
  .references(() => boardColumns.id, { onDelete: 'set null' }),
  /** Приоритет по шкале 0..10: 0 — не задан (по умолчанию), 1 (самый низкий) … 10 (критический) */
  priority: int('priority').default(0).notNull(),
  assignedTo: bigint('assigned_to', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }), // Назначенный исполнитель
  startDate: datetime('start_date', { mode: 'string' }), // Дата начала
  dueDate: datetime('due_date', { mode: 'string' }), // Срок выполнения
  completedDate: datetime('completed_date', { mode: 'string' }), // Дата завершения
  order: int('order').default(0).notNull(), // Порядок сортировки (по важности)
  createdBy: bigint('created_by', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }), // Кто создал
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  boardIndex: index('board_idx').on(table.boardId),
  priorityIndex: index('priority_idx').on(table.priority),
  assignedIndex: index('assigned_idx').on(table.assignedTo),
  orderIndex: index('order_idx').on(table.boardId, table.order),
  columnIndex: index('column_idx').on(table.columnId)
}))

// 3. Исполнители задачи (несколько пользователей на одну задачу).
// ⚠️ `boards_tasks.assigned_to` остаётся как зеркало первого исполнителя
// (обратная совместимость: старые клиенты, дашборд, внешние выборки).
export const boardTaskAssignees = mysqlTable('boards_task_assignees', {
  id: serial('id').primaryKey(),
  taskId: bigint('task_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boardsTasks.id, { onDelete: 'cascade' }), // Ссылка на задачу
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }), // Назначенный исполнитель
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`)
}, (table) => ({
  // Один и тот же пользователь не может быть назначен дважды
  taskUserUnique: uniqueIndex('boards_task_assignees_task_user_uq').on(table.taskId, table.userId),
  taskIndex: index('boards_task_assignees_task_idx').on(table.taskId),
  userIndex: index('boards_task_assignees_user_idx').on(table.userId)
}))

// 4. Подзадачи (плоские, одного уровня — без parentId)
export const boardsSubtasks = mysqlTable('boards_subtasks', {
  id: serial('id').primaryKey(),
  taskId: bigint('task_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boardsTasks.id, { onDelete: 'cascade' }), // Ссылка на задачу
  title: varchar('title', { length: 255 }).notNull(), // Название подзадачи
  description: text('description'), // Описание подзадачи
  isCompleted: boolean('is_completed').default(false).notNull(), // Завершена ли
  completedAt: datetime('completed_at', { mode: 'string' }), // Время завершения
  order: int('order').default(0).notNull(), // Порядок внутри уровня
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  taskIndex: index('task_idx').on(table.taskId),
  completedIndex: index('completed_idx').on(table.isCompleted),
  orderIndex: index('subtask_order_idx').on(table.taskId, table.order)
}))

// 5. Комментарии
export const boardsComments = mysqlTable('boards_comments', {
  id: serial('id').primaryKey(),
  taskId: bigint('task_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boardsTasks.id, { onDelete: 'cascade' }), // Ссылка на задачу
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }), // Автор комментария
  comment: text('comment').notNull(), // Текст комментария
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  taskIndex: index('comment_task_idx').on(table.taskId),
  userIndex: index('comment_user_idx').on(table.userId)
}))

// ============================================
// 8.1. ЖУРНАЛ ИЗМЕНЕНИЙ ДОСОК (boards_log)
// ============================================
// Кто и когда изменил доску/колонку/задачу/подзадачу/комментарий.
// Снапшоты (`entity_title`, `actor_name`) дублируют ключевую информацию,
// чтобы журнал оставался читаемым после удаления/переименования сущностей
// (без join'ов). `changes` — массив { field, from, to } с УЖЕ человекочитаемыми
// значениями (форматирует сервер, см. server/services/boards/logDiff.ts).
// Пишет: server/services/boards/log.ts (recordBoardEvent).
// Читает: GET /api/boards/:id/log (право boards:view).
export const boardsLog = mysqlTable('boards_log', {
  id: serial('id').primaryKey(),
  // Журнал живёт вместе с доской (удаление доски удаляет её журнал)
  boardId: bigint('board_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boards.id, { onDelete: 'cascade' }),
  // Мягкая ссылка на задачу: журнал переживает удаление задачи
  taskId: bigint('task_id', { mode: 'number', unsigned: true })
    .references(() => boardsTasks.id, { onDelete: 'set null' }),
  // Сущность и действие: см. shared/constants/boardLog.ts
  entity: varchar('entity', { length: 20 }).notNull(),
  entityId: bigint('entity_id', { mode: 'number', unsigned: true }),
  // Снимок названия сущности на момент события («Задача «Заливка полов»»)
  entityTitle: varchar('entity_title', { length: 255 }),
  action: varchar('action', { length: 20 }).notNull(),
  // Автор события. onDelete: 'set null' — журнал переживает удаление пользователя
  actorId: bigint('actor_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),
  // Снимок имени автора (журнал читаем без join'а)
  actorName: varchar('actor_name', { length: 255 }),
  // Diff: [{ field, from, to }] — значения уже готовые строки
  changes: json('changes').$type<BoardLogFieldChange[]>(),
  createdAt: datetime('created_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>()
}, (table) => ({
  boardCreatedIndex: index('board_log_board_created_idx').on(table.boardId, table.createdAt),
  boardEntityIndex: index('board_log_board_entity_idx').on(table.boardId, table.entity, table.createdAt),
  boardActorIndex: index('board_log_board_actor_idx').on(table.boardId, table.actorId, table.createdAt),
  taskIndex: index('board_log_task_idx').on(table.taskId, table.createdAt)
}))

// ============================================
// 8.2. ПОДПИСЧИКИ ДОСОК (board_subscribers)
// ============================================
// Пользователь «следит» за доской (колокольчик в шапке доски): получает
// события доски помимо персональных (исполнитель / автор задачи).
// - source: 'manual' — подписался сам или добавлен в настройках доски;
//           'auto'   — автоподписка (создатель доски / автор задачи при
//                      настройке `subscriptions.autoSubscribeCreator`).
// Читает аудитория уведомлений: `server/services/notifications/board/audience.ts`
// (`boardSubscribersProvider`, гейт — `subscriptions.notifySubscribers`).
// Подписка ≠ настройки уведомлений: тонкая настройка типов по доске живёт
// в `user_notification_prefs` (scope `board:<id>`).
export const boardSubscribers = mysqlTable('board_subscribers', {
  id: serial('id').primaryKey(),
  // Подписка живёт с доской
  boardId: bigint('board_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boards.id, { onDelete: 'cascade' }),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Как появилась подписка: 'manual' | 'auto' */
  source: varchar('source', { length: 16 }).default('manual').notNull(),
  createdAt: datetime('created_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>()
}, (table) => ({
  // Один пользователь — одна подписка на доску
  boardUserUnique: uniqueIndex('board_subscribers_board_user_uq').on(table.boardId, table.userId),
  // Подписчики доски (аудитория уведомлений)
  boardIndex: index('board_subscribers_board_idx').on(table.boardId),
  // «Мои подписки» (личные настройки)
  userIndex: index('board_subscribers_user_idx').on(table.userId)
}))

// ============================================
// 👥 ПОДПИСЧИКИ ЗАДАЧ ДОСКИ (board_task_subscribers)
// ============================================
// Пользователь «следит» за конкретной задачей (колокольчик в карточке задачи):
// получает её события (комментарии, завершение/возврат, смену срока) помимо
// персональных оснований (исполнитель / автор задачи).
// - source: 'manual' — подписался сам (или добавлен вручную);
//           'auto'   — автоподписка (автор комментария к задаче).
// Читает аудитория уведомлений: `server/services/notifications/board/audience.ts`
// (`taskSubscribersProvider`), исключения по типу — те же, что у подписчиков
// доски (назначение и удаление задачи — адресные/шумные).
// Подписка ≠ настройки уведомлений: тонкая настройка типов по задаче живёт
// в `user_notification_prefs` (scope `task:<id>`).
export const boardTaskSubscribers = mysqlTable('board_task_subscribers', {
  id: serial('id').primaryKey(),
  // Подписка живёт с задачей (удаление задачи/доски/папки — CASCADE)
  taskId: bigint('task_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => boardsTasks.id, { onDelete: 'cascade' }),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Как появилась подписка: 'manual' | 'auto' */
  source: varchar('source', { length: 16 }).default('manual').notNull(),
  createdAt: datetime('created_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>()
}, (table) => ({
  // Один пользователь — одна подписка на задачу
  taskUserUnique: uniqueIndex('board_task_subs_task_user_uq').on(table.taskId, table.userId),
  // Подписчики задачи (аудитория уведомлений)
  taskIndex: index('board_task_subs_task_idx').on(table.taskId),
  // «Мои подписки на задачи» (личные настройки)
  userIndex: index('board_task_subs_user_idx').on(table.userId)
}))

// ============================================
// 9. Журнал изменений ПОДНЕВКИ (daily-work)
// Хранит, кто и когда создал/изменил/удалил записи подневки (works.workSource='daily').
// Снапшот-поля дублируют ключевую информацию записи, чтобы журнал был читаемым без join'ов.
// ============================================
export const workDailyLog = mysqlTable('work_daily_log', {
  id: serial('id').primaryKey(),
  // Ссылка на запись подневки в `works`. onDelete: 'set null' — журнал переживает удаление подневки
  workId: bigint('work_id', { mode: 'number', unsigned: true })
    .references(() => works.id, { onDelete: 'set null' }),
  // Кто совершил действие. onDelete: 'set null' — журнал сохраняется даже если пользователя удалили
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),
  action: varchar('action', {
    length: 20,
    enum: ['created', 'updated', 'deleted']
  }).notNull(), // Тип действия
  // Снапшот записи подневки (для читаемого отображения)
  contractorType: varchar('contractor_type', {
    length: 50,
    enum: ['master', 'worker', 'subcontractor']
  }),
  contractorId: int('contractor_id'),
  objectId: int('object_id'),
  workDate: datetime('work_date'),
  amount: decimal('amount', { precision: 10, scale: 2 }),
  // JSON: для 'updated' — diff (что и как изменилось)
  changes: text('changes'),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`).notNull()
}, (table) => ({
  workIndex: index('work_daily_log_work_idx').on(table.workId),
  userIndex: index('work_daily_log_user_idx').on(table.userId),
  actionIndex: index('work_daily_log_action_idx').on(table.action),
  createdAtIndex: index('work_daily_log_created_at_idx').on(table.createdAt)
}))

// ============================================
// PERMISSIONS - СИСТЕМА ПРАВ ДОСТУПА (УПРОЩЁННАЯ)
// ============================================

// 1. Справочник страниц системы
export const permissionsPages = mysqlTable('permissions_pages', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 50 }).unique().notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  icon: varchar('icon', { length: 50 }),
  parentId: bigint('parent_id', { mode: 'number', unsigned: true })
    .references((): any => permissionsPages.id, { onDelete: 'set null' }),
  order: int('order').default(0).notNull(),
  // Упрощённый набор: create, edit, delete, special
  hasCreate: boolean('has_create').default(false).notNull(),
  hasEdit: boolean('has_edit').default(false).notNull(),
  hasDelete: boolean('has_delete').default(false).notNull(),
  hasSpecial: boolean('has_special').default(false).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  slugIndex: index('permissions_pages_slug_idx').on(table.slug),
  parentIndex: index('permissions_pages_parent_idx').on(table.parentId),
  orderIndex: index('permissions_pages_order_idx').on(table.order),
  activeIndex: index('permissions_pages_active_idx').on(table.isActive)
}))

// 2. Базовые права для ролей
export const permissionsRoleAccess = mysqlTable('permissions_role_access', {
  id: serial('id').primaryKey(),
  role: varchar('role', {
    length: 50,
    enum: ['admin', 'manager', 'foreman', 'master', 'worker', 'partner']
  }).notNull(),
  pageSlug: varchar('page_slug', { length: 50 })
    .notNull()
    .references(() => permissionsPages.slug, { onDelete: 'cascade' }),
  canView: boolean('can_view').default(false).notNull(),
  canCreate: boolean('can_create').default(false).notNull(),
  canEdit: boolean('can_edit').default(false).notNull(),
  canDelete: boolean('can_delete').default(false).notNull(),
  canSpecial: boolean('can_special').default(false).notNull(),
  comment: text('comment'),
  updatedBy: bigint('updated_by', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  roleIndex: index('permissions_role_access_role_idx').on(table.role),
  pageIndex: index('permissions_role_access_page_idx').on(table.pageSlug),
  uniqueRolePage: index('permissions_role_access_unique_idx').on(table.role, table.pageSlug),
  activeIndex: index('permissions_role_access_active_idx').on(table.isActive)
}))

// 3. Переопределения прав для конкретных пользователей
export const permissionsUserOverrides = mysqlTable('permissions_user_overrides', {
  id: serial('id').primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  pageSlug: varchar('page_slug', { length: 50 })
    .notNull()
    .references(() => permissionsPages.slug, { onDelete: 'cascade' }),
  canView: boolean('can_view'),
  canCreate: boolean('can_create'),
  canEdit: boolean('can_edit'),
  canDelete: boolean('can_delete'),
  canSpecial: boolean('can_special'),
  reason: text('reason'),
  expiresAt: datetime('expires_at', { mode: 'string' }),
  createdBy: bigint('created_by', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  userIndex: index('permissions_user_overrides_user_idx').on(table.userId),
  pageIndex: index('permissions_user_overrides_page_idx').on(table.pageSlug),
  uniqueUserPage: index('permissions_user_overrides_unique_idx').on(table.userId, table.pageSlug),
  expiresIndex: index('permissions_user_overrides_expires_idx').on(table.expiresAt),
  activeIndex: index('permissions_user_overrides_active_idx').on(table.isActive)
}))



// ============================================
// 📊 АНАЛИТИКА ПОСЕТИТЕЛЕЙ ПУБЛИЧНОГО САЙТА
// ============================================
// Горячее состояние живёт в памяти (server/utils/visitorRegistry.ts),
// в БД оно сбрасывается батчами (server/utils/visitorStorage.ts).
// IP хранится только в виде хэша с солью (ip_hash) — не персональные данные в явном виде.

// Посетитель (один браузер, ID берётся из cookie visitor_id)
export const siteVisitors = mysqlTable('site_visitors', {
  id: varchar('id', { length: 64 }).primaryKey(),
  firstSeenAt: datetime('first_seen_at', { mode: 'string' }).notNull(),
  lastSeenAt: datetime('last_seen_at', { mode: 'string' }).notNull(),
  visitsCount: int('visits_count').default(1).notNull(),
  firstChannel: varchar('first_channel', { length: 30 }),
  firstReferrerHost: varchar('first_referrer_host', { length: 255 }),
  firstUtmSource: varchar('first_utm_source', { length: 100 }),
  firstUtmMedium: varchar('first_utm_medium', { length: 100 }),
  firstUtmCampaign: varchar('first_utm_campaign', { length: 255 }),
  firstLandingPath: varchar('first_landing_path', { length: 300 }),
  ymClientId: varchar('ym_client_id', { length: 64 }), // clientID Яндекс.Метрики (для сверки отчётов)
  hasConverted: boolean('has_converted').default(false).notNull(),
  linkedUserId: int('linked_user_id'), // ID пользователя-сотрудника, если визит «свой» (после логина)
  createdAt: datetime('created_at', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`)
}, (table) => ({
  lastSeenIndex: index('site_visitors_last_seen_idx').on(table.lastSeenAt),
  firstChannelIndex: index('site_visitors_first_channel_idx').on(table.firstChannel, table.firstSeenAt)
}))

// Визит (сессия): новый визит начинается после 30 минут без активности
export const siteVisitorSessions = mysqlTable('site_visitor_sessions', {
  id: varchar('id', { length: 32 }).primaryKey(),
  visitorId: varchar('visitor_id', { length: 64 }).notNull(),
  visitNumber: int('visit_number').default(1).notNull(),
  startedAt: datetime('started_at', { mode: 'string' }).notNull(),
  lastActivityAt: datetime('last_activity_at', { mode: 'string' }).notNull(),
  endedAt: datetime('ended_at', { mode: 'string' }),
  activeSeconds: int('active_seconds').default(0).notNull(), // время в видимой вкладке
  pagesCount: int('pages_count').default(0).notNull(),
  eventsCount: int('events_count').default(0).notNull(),
  isBounce: boolean('is_bounce').default(false).notNull(),
  converted: boolean('converted').default(false).notNull(),
  linkedUserId: int('linked_user_id'), // ID пользователя-сотрудника, если визит «свой» (после логина)
  landingPath: varchar('landing_path', { length: 300 }),
  exitPath: varchar('exit_path', { length: 300 }),
  referrerHost: varchar('referrer_host', { length: 255 }),
  referrerType: varchar('referrer_type', {
    length: 20,
    enum: ['direct', 'search', 'social', 'referral']
  }).default('direct').notNull(),
  channel: varchar('channel', { length: 30 }).default('direct').notNull(),
  utmSource: varchar('utm_source', { length: 100 }),
  utmMedium: varchar('utm_medium', { length: 100 }),
  utmCampaign: varchar('utm_campaign', { length: 255 }),
  utmTerm: varchar('utm_term', { length: 255 }),
  utmContent: varchar('utm_content', { length: 255 }),
  yclid: varchar('yclid', { length: 100 }),
  gclid: varchar('gclid', { length: 150 }),
  ipHash: varchar('ip_hash', { length: 64 }),
  country: varchar('country', { length: 60 }),
  region: varchar('region', { length: 100 }),
  city: varchar('city', { length: 100 }),
  deviceType: varchar('device_type', { length: 20 }).default('unknown').notNull(),
  os: varchar('os', { length: 30 }),
  browser: varchar('browser', { length: 40 }),
  screenW: int('screen_w'),
  screenH: int('screen_h'),
  viewportW: int('viewport_w'),
  viewportH: int('viewport_h'),
  language: varchar('language', { length: 20 }),
  timezone: varchar('timezone', { length: 64 }),
  userAgent: text('user_agent'),
  isBot: boolean('is_bot').default(false).notNull()
}, (table) => ({
  visitorStartedIndex: index('svs_visitor_started_idx').on(table.visitorId, table.startedAt),
  startedIndex: index('svs_started_idx').on(table.startedAt),
  channelStartedIndex: index('svs_channel_started_idx').on(table.channel, table.startedAt),
  campaignIndex: index('svs_utm_campaign_idx').on(table.utmCampaign, table.startedAt),
  landingIndex: index('svs_landing_idx').on(table.landingPath, table.startedAt)
}))

// Просмотр страницы внутри визита
export const siteVisitorPageviews = mysqlTable('site_visitor_pageviews', {
  id: serial('id').primaryKey(),
  sessionId: varchar('session_id', { length: 32 }).notNull(),
  visitorId: varchar('visitor_id', { length: 64 }).notNull(),
  path: varchar('path', { length: 300 }).notNull(),
  enteredAt: datetime('entered_at', { mode: 'string' }).notNull(),
  durationSec: int('duration_sec').default(0).notNull(), // активное время на странице
  maxScrollPct: int('max_scroll_pct').default(0).notNull()
}, (table) => ({
  sessionIndex: index('svp_session_idx').on(table.sessionId, table.enteredAt),
  pathEnteredIndex: index('svp_path_entered_idx').on(table.path, table.enteredAt),
  enteredIndex: index('svp_entered_idx').on(table.enteredAt)
}))

// Конверсионные и прочие события (клик по телефону, мессенджеру, отправка формы…)
export const siteVisitorEvents = mysqlTable('site_visitor_events', {
  id: serial('id').primaryKey(),
  sessionId: varchar('session_id', { length: 32 }).notNull(),
  visitorId: varchar('visitor_id', { length: 64 }).notNull(),
  type: varchar('type', { length: 40 }).notNull(),
  path: varchar('path', { length: 300 }),
  meta: json('meta').$type<Record<string, string | number | boolean | null>>(),
  createdAt: datetime('created_at', { mode: 'string' }).notNull()
}, (table) => ({
  sessionIndex: index('sve_session_idx').on(table.sessionId),
  typeCreatedIndex: index('sve_type_created_idx').on(table.type, table.createdAt),
  visitorIndex: index('sve_visitor_idx').on(table.visitorId, table.createdAt)
}))

// ============================================
// 📈 ПОВЕДЕНИЕ: КЛИКИ, СКРОЛЛ-ОРИЕНТИРЫ, ОШИБКИ КЛИЕНТА
// ============================================
// Агрегаты по дням (без session_id — маленькие и быстрые). Пишутся из реестра
// батчами (server/utils/visitorStorage.ts) с инкрементом счётчиков по уникальному
// ключу. Визиты сотрудников (linked_user_id) в агрегаты не попадают.
// Раздел UI: /cabinet/analytics → вкладка «Поведение» (только admin).

// Тепловая карта кликов: сетка 5% документа (x/y — проценты, кратны 5)
export const siteClickDaily = mysqlTable('site_click_daily', {
  id: serial('id').primaryKey(),
  day: varchar('day', { length: 10 }).notNull(), // 'YYYY-MM-DD'
  path: varchar('path', { length: 300 }).notNull(),
  deviceType: varchar('device_type', { length: 20 }).default('unknown').notNull(),
  xBucket: int('x_bucket').notNull(),
  yBucket: int('y_bucket').notNull(),
  clicks: int('clicks').default(0).notNull()
}, (table) => ({
  uniqueBucket: uniqueIndex('scd_unique_idx').on(table.day, table.path, table.deviceType, table.xBucket, table.yBucket),
  dayPathIndex: index('scd_day_path_idx').on(table.day, table.path)
}))

// Клики по интерактивным элементам (подпись элемента ≤ 40 символов)
export const siteClickTargetDaily = mysqlTable('site_click_target_daily', {
  id: serial('id').primaryKey(),
  day: varchar('day', { length: 10 }).notNull(), // 'YYYY-MM-DD'
  path: varchar('path', { length: 300 }).notNull(),
  deviceType: varchar('device_type', { length: 20 }).default('unknown').notNull(),
  label: varchar('label', { length: 120 }).notNull(),
  clicks: int('clicks').default(0).notNull()
}, (table) => ({
  uniqueTarget: uniqueIndex('sctd_unique_idx').on(table.day, table.path, table.deviceType, table.label),
  dayPathIndex: index('sctd_day_path_idx').on(table.day, table.path)
}))

// Секции-ориентиры страницы (для карты скролла): последняя схема на путь × устройство
export const sitePageLandmarks = mysqlTable('site_page_landmarks', {
  id: serial('id').primaryKey(),
  path: varchar('path', { length: 300 }).notNull(),
  deviceType: varchar('device_type', { length: 20 }).default('unknown').notNull(),
  landmarks: json('landmarks').$type<Array<{ id: string; label: string; top: number }>>(),
  updatedAt: datetime('updated_at', { mode: 'string' }).notNull()
}, (table) => ({
  uniqueLandmarks: uniqueIndex('spl_unique_idx').on(table.path, table.deviceType),
  updatedIndex: index('spl_updated_idx').on(table.updatedAt)
}))

// Ошибки клиента (window.onerror / unhandledrejection), сгруппированные по fingerprint
export const siteClientErrorsDaily = mysqlTable('site_client_errors_daily', {
  id: serial('id').primaryKey(),
  day: varchar('day', { length: 10 }).notNull(), // 'YYYY-MM-DD'
  fingerprint: varchar('fingerprint', { length: 64 }).notNull(),
  path: varchar('path', { length: 300 }).notNull(),
  message: varchar('message', { length: 500 }).notNull(),
  source: varchar('source', { length: 300 }),
  deviceType: varchar('device_type', { length: 20 }).default('unknown').notNull(),
  browser: varchar('browser', { length: 40 }),
  count: int('count').default(0).notNull(),
  sessions: int('sessions').default(0).notNull(),
  sampleStack: text('sample_stack'),
  lastSessionId: varchar('last_session_id', { length: 32 }),
  lastVisitorId: varchar('last_visitor_id', { length: 64 }),
  firstSeenAt: datetime('first_seen_at', { mode: 'string' }),
  lastSeenAt: datetime('last_seen_at', { mode: 'string' })
}, (table) => ({
  uniqueError: uniqueIndex('sced_unique_idx').on(table.day, table.fingerprint, table.path, table.deviceType),
  dayIndex: index('sced_day_idx').on(table.day),
  fingerprintIndex: index('sced_fingerprint_idx').on(table.fingerprint)
}))


// ============================================
// ПАРТНЁРЫ (риелторы, дизайнеры и пр.)
// ============================================

// Профиль партнёра (связь 1-к-1 с пользователем роли 'partner')
export const partners = mysqlTable('partners', {
  id: serial('id').primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .references(() => users.id, { onDelete: 'set null' }),
  // Тип партнёра: риелтор (текущая страница /partner), дизайнер (будет отдельная страница) и т.д.
  type: varchar('type', {
    length: 30,
    enum: ['realtor', 'designer']
  }).default('realtor').notNull(),
  companyName: varchar('company_name', { length: 255 }),
  contactPerson: varchar('contact_person', { length: 255 }),
  phone: varchar('phone', { length: 255 }),
  email: varchar('email', { length: 255 }),
  comment: text('comment'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  userIndex: index('partner_user_idx').on(table.userId),
  activeIndex: index('partner_active_idx').on(table.isActive)
}))

// Лиды (сделки) от партнёров
export const partnerLeads = mysqlTable('partner_leads', {
  id: serial('id').primaryKey(),
  leadNumber: varchar('lead_number', { length: 20 }).unique().notNull(), // Напр. GP-00152
  partnerId: bigint('partner_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => partners.id, { onDelete: 'cascade' }),
  objectId: bigint('object_id', { mode: 'number', unsigned: true })
    .references(() => objects.id, { onDelete: 'set null' }), // Связь с объектом, когда лид станет объектом

  clientName: varchar('client_name', { length: 255 }).notNull(),
  clientPhone: varchar('client_phone', { length: 50 }).notNull(),
  objectAddress: text('object_address'),
  objectArea: decimal('object_area', { precision: 10, scale: 2 }),
  description: text('description'),

  // Осведомлённость клиента о рекомендации (см. shared/constants/partners.ts):
  //  - aware      — клиент знает, можно звонить сразу (по умолчанию);
  //  - not_warned — клиент пока не в курсе: сначала связаться с партнёром;
  //  - hidden     — партнёр просит не сообщать клиенту о рекомендации вовсе.
  clientAwareness: varchar('client_awareness', {
    length: 20,
    enum: ['aware', 'not_warned', 'hidden']
  }).default('aware').notNull(),

  // Этапы сделки
  status: varchar('status', {
    length: 30,
    enum: [
      'new',             // Лид зарегистрирован
      'contacted',       // Связались с клиентом
      'visit_scheduled', // Выезд на объект (запланирован)
      'visit_done',      // Выезд состоялся
      'contract_signed', // Договор подписан
      'first_payment',   // Первый платёж получен
      'reward_paid',     // Вознаграждение выплачено
      'rejected',        // Отклонен
      'cancelled'        // Отменен
    ]
  }).default('new').notNull(),

  // Финансы
  contractAmount: decimal('contract_amount', { precision: 12, scale: 2 }), // Сумма договора
  rewardAmount: decimal('reward_amount', { precision: 10, scale: 2 }).default('0.00').notNull(), // Вознаграждение партнера

  createdAt: datetime('created_at').default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at').default(sql`CURRENT_TIMESTAMP`).notNull().$type<Date>()
}, (table) => ({
  partnerIndex: index('partner_lead_partner_idx').on(table.partnerId),
  statusIndex: index('partner_lead_status_idx').on(table.status),
  objectIndex: index('partner_lead_object_idx').on(table.objectId)
}))


// ============================================
// 📊 АНАЛИТИКА ПОИСКОВЫХ ЗАПРОСОВ (Яндекс Вебмастер, расширенная выгрузка)
// ============================================
// Сервис: server/services/yandexWebmaster/. Страница кабинета: /cabinet/analytics (только admin).

// Настройки сборщика (key/value): автосбор вкл/выкл, сообщения для UI
export const analyticsYaSettings = mysqlTable('analytics_ya_settings', {
  key: varchar('key', { length: 64 }).primaryKey(),
  value: varchar('value', { length: 500 }).notNull(),
  updatedAt: datetime('updated_at', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`)
})

// Задачи выгрузки: одна задача = одна страница × набор дат (daysCount дней = daysCount единиц лимита)
export const analyticsYaTasks = mysqlTable('analytics_ya_tasks', {
  id: serial('id').primaryKey(),
  taskId: varchar('task_id', { length: 64 }).notNull(), // UUID задачи в Яндексе
  path: varchar('path', { length: 255 }).notNull(),
  dates: text('dates').notNull(), // JSON-массив 'YYYY-MM-DD'
  daysCount: int('days_count').notNull(),
  status: varchar('status', { length: 20, enum: ['in_progress', 'success', 'failed'] }).default('in_progress').notNull(),
  source: varchar('source', { length: 10, enum: ['manual', 'auto'] }).default('manual').notNull(),
  rowsCount: int('rows_count').default(0).notNull(),
  error: varchar('error', { length: 500 }),
  createdAt: datetime('created_at', { mode: 'string' }).notNull(), // МСК, задаётся кодом (учёт суточного лимита)
  finishedAt: datetime('finished_at', { mode: 'string' })
}, (table) => ({
  taskIdIndex: uniqueIndex('analytics_ya_tasks_task_id_uq').on(table.taskId),
  statusIndex: index('analytics_ya_tasks_status_idx').on(table.status),
  pathIndex: index('analytics_ya_tasks_path_idx').on(table.path),
  createdIndex: index('analytics_ya_tasks_created_idx').on(table.createdAt)
}))

// Покрытие: какие дни по каким страницам уже загружены (даже если запросов за день 0)
export const analyticsYaPageDays = mysqlTable('analytics_ya_page_days', {
  id: serial('id').primaryKey(),
  path: varchar('path', { length: 255 }).notNull(),
  date: varchar('date', { length: 10 }).notNull() // YYYY-MM-DD
}, (table) => ({
  pathDateUnique: uniqueIndex('analytics_ya_page_days_uq').on(table.path, table.date)
}))

// Строки выгрузки: день × страница × поисковый запрос × регион
export const analyticsYaQueries = mysqlTable('analytics_ya_queries', {
  id: serial('id').primaryKey(),
  path: varchar('path', { length: 255 }).notNull(),
  date: varchar('date', { length: 10 }).notNull(),
  query: varchar('query', { length: 255 }).notNull(),
  region: varchar('region', { length: 64 }).default('').notNull(), // как пришло в файле (id или название)
  clicks: int('clicks').default(0).notNull(),
  impressions: int('impressions').default(0).notNull(),
  position: decimal('position', { precision: 8, scale: 2 }).default('0.00').notNull()
}, (table) => ({
  rowUnique: uniqueIndex('analytics_ya_queries_uq').on(table.path, table.date, table.query, table.region),
  pathDateIndex: index('analytics_ya_queries_path_date_idx').on(table.path, table.date)
}))


// ============================================
// ⚙️ ПЕРСОНАЛЬНЫЕ НАСТРОЙКИ ПОЛЬЗОВАТЕЛЕЙ
// ============================================
// Одна строка на пользователя. В `settings` — только ПЕРЕОПРЕДЕЛЕНИЯ от дефолтов
// (sparse JSON), например:
//   { "theme": { "cabinet": "light" },
//     "notifications": { "userStatus": { "soundEnabled": true } } }
//
// Дефолты, валидация и слияние — в коде:
//   shared/types/userSettings.ts     — Zod-схемы и типы (UserSettings / UserSettingsPatch)
//   shared/constants/userSettings.ts — USER_SETTINGS_DEFAULTS
//   shared/utils/userSettings.ts     — normalize / diff / apply
//
// 🔮 Новая настройка = правка реестра в shared/, БЕЗ миграции БД: у существующих
// пользователей ключа нет → слияние с дефолтами подставит значение.
// Приложение читает/пишет только через server/utils/userSettings.ts и /api/settings.
export const userSettings = mysqlTable('user_settings', {
  id: serial('id').primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  settings: json('settings').$type<UserSettingsPatch>().notNull(),
  // Версия структуры настроек (для будущих миграций формата JSON)
  version: int('version').default(1).notNull(),
  createdAt: datetime('created_at', { mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>()
}, (table) => ({
  // Одна строка настроек на пользователя (NULL не бывает — userId NOT NULL)
  userUnique: uniqueIndex('user_settings_user_uq').on(table.userId)
}))


// ============================================
// 🔔 ЦЕНТР УВЕДОМЛЕНИЙ КАБИНЕТА
// ============================================
// Собственная таблица уведомлений (колокольчик в сайдбаре + /cabinet/notifications).
// ⚠️ Сырые события аналитики (site_visitor_events) сюда НЕ смешиваются: уведомление —
// самостоятельная запись с копией нужных полей события (payload) и мягкой ссылкой
// на источник (source_type + source_id, без FK). Так состояние «прочитано» (read_at)
// работает одинаково для всех категорий, а сырые данные остаются нетронутыми.
//
// Модель: одна строка на получателя (fan-out при создании). Для небольшой команды CRM
// это самый простой вариант: «прочитать всё» = один UPDATE, счётчик непрочитанных —
// один SELECT ... GROUP BY category, а персональные уведомления (например, доски:
// «вам назначили задачу») ложатся в ту же модель без изменений.
//
// Категории: см. shared/constants/notifications.ts (NOTIFICATION_CATEGORIES).
// Дублирование enum здесь — как у users.role: значения обязаны совпадать
// (проверяется unit-тестом tests/notifications.test.ts).
export const userNotifications = mysqlTable('user_notifications', {
  id: serial('id').primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  category: varchar('category', {
    length: 32,
    enum: ['leads', 'boards', 'system']
  }).notNull(),
  // Тип события (см. NOTIFICATION_TYPES), напр. 'lead.form_submit'
  type: varchar('type', { length: 64 }).notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  body: text('body'),
  // Внутренний путь кабинета для кнопки «Перейти» (если есть)
  link: varchar('link', { length: 512 }),
  // Снимок данных события: имя, телефон, форма, страница, канал визита…
  payload: json('payload').$type<NotificationPayload>(),
  // Мягкая ссылка на источник (например 'site_visitor_event' + id события)
  sourceType: varchar('source_type', { length: 40 }),
  sourceId: varchar('source_id', { length: 64 }),
  // Ключ идемпотентности (защита от дублей: двойной клик/ретрай).
  // NULL допускается многократно — уникальный индекс (user_id, dedupe_key)
  // в MySQL не конфликтует по NULL.
  dedupeKey: varchar('dedupe_key', { length: 128 }),
  // Ключ анти-спам склейки (например 'board:task:345:board.task_due_changed'):
  // повторное событие в окне NOTIFICATION_COALESCE_WINDOW_MS обновляет
  // существующую запись, а не создаёт новую (см. createForUsers → coalesce).
  coalesceKey: varchar('coalesce_key', { length: 128 }),
  createdAt: datetime('created_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>(),
  // NULL — не прочитано
  readAt: datetime('read_at', { mode: 'string' })
}, (table) => ({
  // Лента пользователя (сортировка по дате)
  userCreatedIndex: index('un_user_created_idx').on(table.userId, table.createdAt),
  // Счётчик непрочитанных и «прочитать всё»
  userReadIndex: index('un_user_read_idx').on(table.userId, table.readAt),
  // Непрочитанные по категории (вкладки и «прочитать всё в разделе»)
  userCategoryReadIndex: index('un_user_cat_read_idx').on(table.userId, table.category, table.readAt),
  // Идемпотентность создания: один и тот же ключ не создаст дубль у пользователя
  dedupeUnique: uniqueIndex('un_user_dedupe_uq').on(table.userId, table.dedupeKey),
  // Поиск цели анти-спам склейки: последнее непрочитанное в окне по ключу
  userCoalesceIndex: index('un_user_coalesce_idx').on(table.userId, table.coalesceKey, table.createdAt)
}))

// ============================================
// ⚙️ НАСТРОЙКИ УВЕДОМЛЕНИЙ ПОЛЬЗОВАТЕЛЯ (user_notification_prefs)
// ============================================
// Включён ли тип уведомлений у пользователя. Строка = одно переопределение:
// - scope: 'global' | 'board:<id>' | 'task:<id>' (задел: настройки уровня доски/задачи);
// - type:  конкретный тип (NOTIFICATION_TYPES) или '*' — вся категория;
// - enabled: вкл/выкл.
// Разрешение конфликтов (task > board > global, точный тип > '*'):
// shared/utils/notificationPrefs.ts → resolveNotificationPreference().
// Применяется ДО создания уведомления (выключенное не попадает ни в ленту,
// ни в счётчик непрочитанных).
export const userNotificationPrefs = mysqlTable('user_notification_prefs', {
  id: serial('id').primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Область: 'global' | 'board:<id>' | 'task:<id>' */
  scope: varchar('scope', { length: 32 }).default('global').notNull(),
  /** Категория уведомления: leads | boards | system */
  category: varchar('category', { length: 32 }).notNull(),
  /** Тип уведомления или '*' (вся категория) */
  type: varchar('type', { length: 64 }).default('*').notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  createdAt: datetime('created_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>(),
  updatedAt: datetime('updated_at', { mode: 'string' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$type<string>()
}, (table) => ({
  // Одно переопределение на пользователя в разрезе (область, категория, тип)
  userScopeUnique: uniqueIndex('unp_user_scope_uq').on(
    table.userId,
    table.scope,
    table.category,
    table.type
  ),
  userIndex: index('unp_user_idx').on(table.userId)
}))

