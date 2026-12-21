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
  profitability: { best: DashProfitRow[]; worst: DashProfitRow[] }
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
