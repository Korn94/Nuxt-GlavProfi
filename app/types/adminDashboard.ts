// app/types/adminDashboard.ts
// Типы ответа GET /api/dashboard/admin (см. server/api/dashboard/admin.get.ts)

export interface DashFinance {
  comings: number
  expenses: number
  materialsBalance: number
  pendingWorks: number
  prev: { comings: number; expenses: number; materialsBalance: number; pendingWorks: number }
}

export interface DashObjectRef {
  id: number
  name: string
  address: string | null
  plannedEndDate: string | null
  foremanName: string | null
  daysOverdue?: number
  daysLeft?: number
}

export interface DashDocStats {
  unsignedContracts: number
  unpaidInvoices: number
  actsToSign: number
}

export interface DashProfitRow {
  id: number
  name: string
  status: string
  income: number
  profit: number
  margin: number | null
  /** Смета (итог по object_budget) */
  budget: number
  /** Остаток к доплате: max(0, смета − фактический приход) */
  receivable: number
  /** Прибыль после доплаты остатка (profit + receivable) */
  expectedProfit: number
  /** Фактическая дата завершения (если проставлена) */
  completedDate?: string | null
}

export interface DashProfitPerMonthRow extends DashProfitRow {
  /** Длительность объекта в месяцах (старт → завершение) */
  months: number
  /** Прибыль после доплаты в месяц, ₽/мес */
  profitPerMonth: number
  /** Маржа в месяц: маржа (%) / длительность, п.п./мес */
  marginPerMonth: number | null
}

/** Объект в работе: сколько приходов ещё предстоит получить по смете */
export interface DashExpectedPaymentRow {
  id: number
  name: string
  status: string
  income: number
  budget: number
  /** max(0, смета − фактический приход) */
  expected: number
}

export interface DashContractorRow {
  id: number
  name: string
  type: 'master' | 'worker' | 'foreman' | 'office'
  balance: number
}

export interface DashOperation {
  key: string
  type: 'income' | 'expense'
  amount: number
  comment: string | null
  operationDate: string | null
  objectId: number | null
  objectName: string | null
  category: string | null
}

export interface DashTask {
  id: number
  title: string
  dueDate: string | null
  priority: string
  assigneeName: string | null
}

/** Цвета темы кабинета для графиков (canvas не понимает CSS var()) */
export interface DashChartColors {
  text: string
  muted: string
  grid: string
  tooltipBg: string
  tooltipText: string
}

export interface AdminDashboardData {
  generatedAt: string
  period: { startDate: string; endDate: string; prevStartDate: string; prevEndDate: string }
  finance: DashFinance
  categories: Array<{ type: string; total: number }>
  trend: Array<{ month: string; comings: number; expenses: number; profit: number }>
  objects: {
    stats: { active: number; waiting: number; completed: number; canceled: number; inProgress: number; total: number }
    overdueTotal: number
    overdue: DashObjectRef[]
    upcomingTotal: number
    upcoming: DashObjectRef[]
  }
  documents: { inProgress: DashDocStats; completed: DashDocStats }
  profitability: {
    best: DashProfitRow[]
    worst: DashProfitRow[]
    /** Топ по прибыли в месяц (нормализация по длительности объекта) */
    perMonth: DashProfitPerMonthRow[]
  }
  payments: {
    /** Завершённые объекты, которые ждут доплату (есть остаток по смете) */
    awaiting: {
      count: number
      /** Общая сумма недоплат (сумма остатков по смете) */
      total: number
      /** Должники по отдельности (топ-5 по сумме остатка) */
      list: DashProfitRow[]
    }
    /** Объекты в работе: сколько приходов ещё предстоит получить */
    inWork: {
      count: number
      /** Общая сумма ожидаемых приходов */
      total: number
      /** Объекты по отдельности (топ-5 по сумме остатка) */
      list: DashExpectedPaymentRow[]
    }
  }
  contractors: {
    byType: Record<string, { count: number; totalBalance: number }>
    totalBalance: number
    debtorsTotal: number
    debtors: DashContractorRow[]
    creditorsTotal: number
    creditors: DashContractorRow[]
  }
  tasks: {
    open: number
    overdue: number
    mine: number
    overdueList: DashTask[]
  }
  recentOperations: DashOperation[]
}
