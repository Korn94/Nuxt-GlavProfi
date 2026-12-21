// server/utils/adminDashboard/objects.ts
/**
 * Сводка по объектам: статусы, просроченные и ближайшие по сроку, документы, прибыльность.
 * Всё считается одним проходом по спискам из БД (без N+1, без выгрузки смет/операций).
 * Прибыльность отдаётся в двух вариантах: как раньше (без ЗП) и с распределённой ЗП
 * (прораб объекта, офис и мастера на ЗП — см. allocateSalary).
 */
import { eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { objects, objectContracts, objectInvoices, objectActs, objectBudget, materials, comings, expenses, works, foremans } from '../../db/schema'
import { DAY_MS, isInternalObject, num } from './shared'

const UPCOMING_DAYS = 14
const TOP = 5

const docEmpty = () => ({ unsignedContracts: 0, unpaidInvoices: 0, actsToSign: 0 })

/**
 * Прибыльность считаем только по завершённым объектам: статус «Завершён»
 * или проставлена фактическая дата завершения (`completedDate`).
 * У активных объектов полученный аванс искажает «прибыль» — расходы ещё не собраны.
 * Отменённые объекты не учитываются никогда.
 */
export const isProfitabilityEligible = (o: { status: string; completedDate?: string | null }): boolean =>
  o.status !== 'canceled' && (o.status === 'completed' || Boolean(o.completedDate))

/**
 * Прибыльность объекта: фактическая прибыль, остаток к доплате и итог по смете.
 * - profit = приход + материалы клиента − материалы − работы (как в calculateObjectFinance).
 * - receivable = max(0, смета − фактический приход) — «Остаток по смете» из карточки объекта.
 *   Нужен для фактически завершённых объектов, которые ждут последнюю оплату:
 *   расходы уже собраны, а прибыль по поступившим деньгам занижена.
 * - expectedProfit = profit + receivable — прибыль после доплаты остатка.
 */
export function computeObjectProfitability(d: {
  income: number
  works: number
  matIn: number
  matOut: number
  budget: number
}): { profit: number; receivable: number; expectedProfit: number } {
  const profit = d.income + d.matIn - d.matOut - d.works
  const receivable = Math.max(0, d.budget - d.income)
  return { profit, receivable, expectedProfit: profit + receivable }
}

/** Средняя длина месяца для пересчёта длительности объекта */
export const DAYS_PER_MONTH = 30.44

/** Timestamp начала дня из даты БД ('YYYY-MM-DD…', 'YYYY-MM-DD HH:mm:ss' или Date) */
const dayStartMs = (value?: string | Date | null): number => {
  if (!value) return NaN
  if (value instanceof Date) {
    const t = value.getTime()
    return Number.isNaN(t) ? NaN : new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  }
  const t = new Date(`${String(value).slice(0, 10)}T00:00:00`).getTime()
  return Number.isNaN(t) ? NaN : t
}

/**
 * Длительность объекта в месяцах: от даты начала до завершения.
 * Конец — фактическая дата завершения, иначе дата смены статуса (`statusDate`).
 * Точность — 4 знака (дни / 30,44): для коротких объектов округление до 0,1 мес.
 * заметно искажает прибыль в месяц, поэтому округляем только при показе.
 * null — если дат не хватает или конец раньше начала.
 */
export function objectDurationMonths(d: {
  startDate?: string | null
  completedDate?: string | null
  statusDate?: string | null
}): number | null {
  const start = dayStartMs(d.startDate)
  const end = dayStartMs(d.completedDate || d.statusDate)
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null
  const days = Math.round((end - start) / DAY_MS) + 1
  return Math.round((days / DAYS_PER_MONTH) * 10000) / 10000
}

/**
 * Прибыльность в месяц — нормализация по длительности, чтобы честно сравнивать
 * объекты разной длительности (короткий объект с меньшей прибылью может быть выгоднее).
 * - profitPerMonth — прибыль после доплаты в месяц, ₽/мес.
 * - marginPerMonth — маржа в месяц: маржа (%) / длительность, п.п./мес.
 */
export function profitabilityPerMonth(d: {
  expectedProfit: number
  margin: number | null
  months: number
}): { profitPerMonth: number; marginPerMonth: number | null } {
  const months = d.months > 0 ? d.months : 1
  return {
    profitPerMonth: Math.round(d.expectedProfit / months),
    marginPerMonth: d.margin === null ? null : Math.round((d.margin / months) * 10) / 10
  }
}

/** Границы месяца выплаты (по локальным дням): первый и последний день месяца */
export function monthBounds(date: Date | string): { startMs: number; endMs: number } {
  const d = date instanceof Date ? date : new Date(date)
  const y = d.getFullYear()
  const m = d.getMonth()
  return {
    startMs: new Date(y, m, 1).getTime(),
    endMs: new Date(y, m + 1, 0).getTime()
  }
}

/**
 * Окно ведения объекта: от начала до завершения.
 * - start = min(дата начала, самая ранняя операция объекта);
 * - end = max(фактическая дата завершения, дата смены статуса, самая поздняя операция).
 * У многих старых объектов нет startDate/completedDate — тогда опираемся на даты операций.
 * null — если дат нет вовсе или окно пустое.
 */
export function objectActivityWindow(d: {
  startDate?: string | Date | null
  completedDate?: string | Date | null
  statusDate?: string | Date | null
  /** Самая ранняя операция объекта (дата или уже timestamp начала дня в мс) */
  opsMin?: string | Date | number | null
  /** Самая поздняя операция объекта (дата или уже timestamp начала дня в мс) */
  opsMax?: string | Date | number | null
}): { startMs: number; endMs: number } | null {
  const toMs = (v?: string | Date | number | null): number =>
    typeof v === 'number' ? (Number.isFinite(v) ? v : NaN) : dayStartMs(v)
  const starts = [toMs(d.startDate), toMs(d.opsMin)].filter(Number.isFinite)
  const ends = [toMs(d.completedDate), toMs(d.statusDate), toMs(d.opsMax)].filter(Number.isFinite)
  if (!starts.length || !ends.length) return null
  const startMs = Math.min(...starts)
  const endMs = Math.max(...ends)
  return endMs >= startMs ? { startMs, endMs } : null
}

/** Категории ЗП, которые распределяются по объектам (расходы expenseType = 'Зарплата') */
export type SalaryCategory = 'foreman' | 'office' | 'master'

export interface SalaryPayment {
  category: SalaryCategory
  contractorId: number
  amount: number
  date: Date | string | null
}

export interface SalaryObjectRef {
  id: number
  name?: string | null
  foremanId?: number | null
  status?: string | null
  windowStartMs?: number | null
  windowEndMs?: number | null
}

export interface SalaryAllocation {
  foreman: number
  office: number
  master: number
  total: number
}

export interface SalaryAllocationResult {
  /** Распределённая ЗП по объектам */
  byObject: Map<number, SalaryAllocation>
  /** Всего выплат по категориям */
  totals: Record<SalaryCategory, number>
  /** Не распределено (в месяце выплаты нет подходящих объектов / у прораба нет объектов) */
  unallocated: Record<SalaryCategory, number>
}

/**
 * Распределение ЗП по объектам — по месяцам выплат:
 *  - прораб → только объекты, где он указан прорабом (objects.foremanId);
 *  - офис и мастера на ЗП → все объекты (служебные «ГлавПрофи»/«Рыба» исключаем);
 *  - ЗП за месяц делится между объектами, чьё окно ведения пересекается с этим месяцем,
 *    пропорционально числу дней пересечения;
 *  - нет подходящих объектов — сумма попадает в unallocated.
 * Активные и отменённые объекты тоже получатели: они забирают свою долю ЗП за свои месяцы
 * и не перекладывают её на завершённые объекты.
 */
export function allocateSalary(payments: SalaryPayment[], objects: SalaryObjectRef[]): SalaryAllocationResult {
  const empty = (): Record<SalaryCategory, number> => ({ foreman: 0, office: 0, master: 0 })
  const totals = empty()
  const unallocated = empty()
  const byObject = new Map<number, SalaryAllocation>()

  const candidates = objects.filter(o =>
    !isInternalObject(o.name) &&
    Number.isFinite(o.windowStartMs) && Number.isFinite(o.windowEndMs) &&
    (o.windowEndMs as number) >= (o.windowStartMs as number)
  )

  const add = (id: number, category: SalaryCategory, value: number) => {
    let entry = byObject.get(id)
    if (!entry) {
      entry = { foreman: 0, office: 0, master: 0, total: 0 }
      byObject.set(id, entry)
    }
    entry[category] += value
    entry.total += value
  }

  for (const payment of payments) {
    const amount = num(payment.amount)
    if (amount <= 0) continue
    totals[payment.category] += amount

    const date = payment.date instanceof Date ? payment.date : (payment.date ? new Date(payment.date) : null)
    if (!date || Number.isNaN(date.getTime())) {
      unallocated[payment.category] += amount
      continue
    }
    const { startMs, endMs } = monthBounds(date)

    const weights: Array<{ id: number; days: number }> = []
    let weightSum = 0
    for (const o of candidates) {
      if (payment.category === 'foreman' && Number(o.foremanId ?? 0) !== Number(payment.contractorId)) continue
      const from = Math.max(o.windowStartMs as number, startMs)
      const to = Math.min(o.windowEndMs as number, endMs)
      if (to < from) continue
      const days = Math.round((to - from) / DAY_MS) + 1
      if (days <= 0) continue
      weights.push({ id: o.id, days })
      weightSum += days
    }

    if (weightSum <= 0) {
      unallocated[payment.category] += amount
      continue
    }
    for (const w of weights) add(w.id, payment.category, (amount * w.days) / weightSum)
  }

  return { byObject, totals, unallocated }
}

/**
 * Прибыль объекта с учётом распределённой ЗП: profit − salary (после доплаты — аналогично).
 * Маржа пересчитывается от прихода; без прихода — null.
 */
export function applySalaryToProfit(d: {
  profit: number
  expectedProfit: number
  income: number
  salary: number
}): { profitWithSalary: number; expectedProfitWithSalary: number; marginWithSalary: number | null } {
  const salary = Math.max(0, Math.round(num(d.salary)))
  const profitWithSalary = Math.round(d.profit - salary)
  const expectedProfitWithSalary = Math.round(d.expectedProfit - salary)
  const marginWithSalary = d.income > 0
    ? Math.round((profitWithSalary / d.income) * 1000) / 10
    : null
  return { profitWithSalary, expectedProfitWithSalary, marginWithSalary }
}

export async function getObjectsBlock() {
  const [
    objectRows, foremanRows, contractRows, invoiceRows, actRows, materialRows, budgetRows,
    salaryRows, comingOpsRows, workOpsRows, expenseOpsRows
  ] = await Promise.all([
    db.select({
      id: objects.id,
      name: objects.name,
      address: objects.address,
      status: objects.status,
      startDate: objects.startDate,
      plannedEndDate: objects.plannedEndDate,
      completedDate: objects.completedDate,
      statusDate: objects.statusDate,
      foremanId: objects.foremanId,
      totalIncome: objects.totalIncome,
      totalWorks: objects.totalWorks
    }).from(objects),
    db.select({ id: foremans.id, name: foremans.name }).from(foremans),
    db.select({ objectId: objectContracts.objectId, type: objectContracts.type, status: objectContracts.status })
      .from(objectContracts),
    // «Неоплаченный» счёт — статус не 'paid' (отметка об оплате ставится вручную)
    db.select({
      objectId: objectInvoices.objectId,
      open: sql<string>`COALESCE(SUM(CASE WHEN ${objectInvoices.status} <> 'paid' THEN 1 ELSE 0 END), 0)`
    }).from(objectInvoices).groupBy(objectInvoices.objectId),
    db.select({
      objectId: objectActs.objectId,
      open: sql<string>`COALESCE(SUM(CASE WHEN ${objectActs.status} <> 'signed' THEN 1 ELSE 0 END), 0)`
    }).from(objectActs).groupBy(objectActs.objectId),
    db.select({
      objectId: materials.objectId,
      type: materials.type,
      total: sql<string>`COALESCE(SUM(${materials.amount}), 0)`,
      minOp: sql<string>`MIN(${materials.operationDate})`,
      maxOp: sql<string>`MAX(${materials.operationDate})`
    }).from(materials).groupBy(materials.objectId, materials.type),
    // Смета объекта (итог по object_budget) — для расчёта остатка к доплате
    db.select({
      objectId: objectBudget.objectId,
      total: sql<string>`COALESCE(SUM(${objectBudget.amount}), 0)`
    }).from(objectBudget).groupBy(objectBudget.objectId),
    // Зарплаты для распределения по объектам: прораб / офис / мастера на ЗП
    db.select({
      category: expenses.contractorType,
      contractorId: expenses.contractorId,
      amount: expenses.amount,
      date: expenses.operationDate
    }).from(expenses).where(eq(expenses.expenseType, 'Зарплата')),
    // Даты операций по объектам — окно ведения (у многих объектов нет startDate/completedDate)
    db.select({
      objectId: comings.objectId,
      minOp: sql<string>`MIN(${comings.operationDate})`,
      maxOp: sql<string>`MAX(${comings.operationDate})`
    }).from(comings).groupBy(comings.objectId),
    db.select({
      objectId: works.objectId,
      minOp: sql<string>`MIN(${works.operationDate})`,
      maxOp: sql<string>`MAX(${works.operationDate})`
    }).from(works).groupBy(works.objectId),
    db.select({
      objectId: expenses.objectId,
      minOp: sql<string>`MIN(${expenses.operationDate})`,
      maxOp: sql<string>`MAX(${expenses.operationDate})`
    }).from(expenses).groupBy(expenses.objectId)
  ])

  const foremanName = new Map(foremanRows.map(f => [Number(f.id), f.name]))
  const contractByObject = new Map(contractRows.map(c => [Number(c.objectId), c]))
  const openInvoices = new Map(invoiceRows.map(r => [Number(r.objectId), num(r.open)]))
  const openActs = new Map(actRows.map(r => [Number(r.objectId), num(r.open)]))
  const matIn = new Map<number, number>()
  const matOut = new Map<number, number>()
  for (const r of materialRows) {
    (r.type === 'incoming' ? matIn : matOut).set(Number(r.objectId), num(r.total))
  }
  const budgetByObject = new Map(budgetRows.map(r => [Number(r.objectId), num(r.total)]))

  // Окно ведения объекта: у многих старых объектов нет startDate/completedDate,
  // поэтому дополнительно берём границы дат операций (приходы/работы/расходы/материалы)
  const opsMin = new Map<number, number>()
  const opsMax = new Map<number, number>()
  const mergeOps = (objectId: unknown, minOp: unknown, maxOp: unknown) => {
    if (objectId === null || objectId === undefined) return
    const id = Number(objectId)
    const minMs = dayStartMs(minOp as string | Date | null)
    const maxMs = dayStartMs(maxOp as string | Date | null)
    if (Number.isFinite(minMs) && (opsMin.get(id) === undefined || minMs < (opsMin.get(id) as number))) opsMin.set(id, minMs)
    if (Number.isFinite(maxMs) && (opsMax.get(id) === undefined || maxMs > (opsMax.get(id) as number))) opsMax.set(id, maxMs)
  }
  for (const r of materialRows) mergeOps(r.objectId, r.minOp, r.maxOp)
  for (const r of comingOpsRows) mergeOps(r.objectId, r.minOp, r.maxOp)
  for (const r of workOpsRows) mergeOps(r.objectId, r.minOp, r.maxOp)
  for (const r of expenseOpsRows) mergeOps(r.objectId, r.minOp, r.maxOp)

  // Распределение ЗП (прораб объекта / офис / мастера на ЗП) — по месяцам выплат
  const salaryObjects: SalaryObjectRef[] = objectRows
    .filter(o => !isInternalObject(o.name))
    .map(o => {
      const id = Number(o.id)
      const window = objectActivityWindow({
        startDate: o.startDate,
        completedDate: o.completedDate,
        statusDate: o.statusDate,
        opsMin: opsMin.get(id) ?? null,
        opsMax: opsMax.get(id) ?? null
      })
      return {
        id,
        name: o.name,
        foremanId: o.foremanId != null ? Number(o.foremanId) : null,
        status: o.status,
        windowStartMs: window?.startMs ?? null,
        windowEndMs: window?.endMs ?? null
      }
    })
  const salaryPayments: SalaryPayment[] = salaryRows
    .filter(r => r.category === 'foreman' || r.category === 'office' || r.category === 'master')
    .map(r => ({
      category: r.category as SalaryCategory,
      contractorId: Number(r.contractorId ?? 0),
      amount: num(r.amount),
      date: r.date ?? null
    }))
  const salaryAlloc = allocateSalary(salaryPayments, salaryObjects)

  const stats = { active: 0, waiting: 0, completed: 0, canceled: 0, inProgress: 0, total: 0 }
  const documents = { inProgress: docEmpty(), completed: docEmpty() }
  const overdue: any[] = []
  const upcoming: any[] = []
  const profitRows: any[] = []
  const perMonthRows: any[] = []
  const inWorkRows: any[] = []

  const now = Date.now()
  const horizon = now + UPCOMING_DAYS * DAY_MS

  for (const obj of objectRows) {
    const id = Number(obj.id)
    // Служебные объекты («ГлавПрофи», «Рыба») — не проекты: не считаем их в блоках объектов дашборда
    if (isInternalObject(obj.name)) continue
    stats[obj.status]++
    if (obj.status === 'canceled') continue
    stats.total++

    const inProgress = obj.status === 'active' || obj.status === 'waiting'
    if (inProgress) stats.inProgress++

    // Договор не считаем «неподписанным», если он не нужен ('none') или отменён
    const bucket = inProgress ? documents.inProgress : documents.completed
    const contract = contractByObject.get(id)
    const contractNeeded = !contract || (contract.type !== 'none' && contract.status !== 'cancelled')
    if (contractNeeded && contract?.status !== 'signed') bucket.unsignedContracts++
    bucket.unpaidInvoices += openInvoices.get(id) || 0
    bucket.actsToSign += openActs.get(id) || 0

    const plannedEnd = obj.plannedEndDate ? new Date(obj.plannedEndDate).getTime() : NaN
    const base = {
      id,
      name: obj.name,
      address: obj.address,
      plannedEndDate: obj.plannedEndDate,
      foremanName: obj.foremanId ? foremanName.get(Number(obj.foremanId)) || null : null
    }

    // Объект фактически завершён (проставлена «Фактическая дата»), даже если статус ещё «Активный»
    // из-за незакрытых документов/финансов — сроки сдачи к нему не применяются
    const isFinished = Boolean(obj.completedDate)

    if (obj.status === 'active' && !isFinished && !Number.isNaN(plannedEnd)) {
      if (plannedEnd < now) {
        overdue.push({ ...base, daysOverdue: Math.max(1, Math.ceil((now - plannedEnd) / DAY_MS)) })
      } else if (plannedEnd <= horizon) {
        upcoming.push({ ...base, daysLeft: Math.max(0, Math.ceil((plannedEnd - now) / DAY_MS)) })
      }
    }

    // Объекты в работе (ещё не завершены фактически): сколько приходов ещё предстоит
    // получить по смете — max(0, смета − фактический приход)
    if (inProgress && !isFinished) {
      const income = num(obj.totalIncome)
      const budget = budgetByObject.get(id) || 0
      const expected = Math.max(0, budget - income)
      if (expected > 0) {
        inWorkRows.push({ id, name: obj.name, status: obj.status, income, budget, expected })
      }
    }

    // Прибыльность — только по завершённым объектам (статус «Завершён» или проставлена
    // фактическая дата завершения): у активных аванс искажает прибыль, расходы ещё не собраны.
    if (isProfitabilityEligible(obj)) {
      const income = num(obj.totalIncome)
      const worksSum = num(obj.totalWorks)
      if (income > 0) {
        const budget = budgetByObject.get(id) || 0
        const { profit, receivable, expectedProfit } = computeObjectProfitability({
          income, works: worksSum,
          matIn: matIn.get(id) || 0, matOut: matOut.get(id) || 0,
          budget
        })
        const margin = Math.round((profit / income) * 1000) / 10

        // ЗП объекта: прораб (по своим объектам) + офис + мастера на ЗП (по всем объектам)
        const allocated = salaryAlloc.byObject.get(id)
        const salaryForeman = Math.round(allocated?.foreman || 0)
        const salaryOffice = Math.round(allocated?.office || 0)
        const salaryMaster = Math.round(allocated?.master || 0)
        const salary = salaryForeman + salaryOffice + salaryMaster
        const withSalary = applySalaryToProfit({ profit, expectedProfit, income, salary })

        const row = {
          id, name: obj.name, status: obj.status, income, profit, margin,
          budget, receivable, expectedProfit,
          completedDate: obj.completedDate ?? null,
          salaryForeman, salaryOffice, salaryMaster, salary,
          ...withSalary
        }
        profitRows.push(row)

        // Топ по прибыли в месяц: нормализуем по длительности объекта
        const months = objectDurationMonths(obj)
        if (months !== null && expectedProfit > 0) {
          const perMonth = profitabilityPerMonth({ expectedProfit, margin, months })
          if (perMonth.profitPerMonth > 0) {
            // То же в месяц, но с учётом ЗП (может уйти в минус — отфильтруем при выдаче)
            const perMonthSalary = profitabilityPerMonth({
              expectedProfit: withSalary.expectedProfitWithSalary,
              margin: withSalary.marginWithSalary,
              months
            })
            perMonthRows.push({
              ...row, months, ...perMonth,
              profitPerMonthWithSalary: perMonthSalary.profitPerMonth,
              marginPerMonthWithSalary: perMonthSalary.marginPerMonth
            })
          }
        }
      }
    }
  }

  overdue.sort((a, b) => b.daysOverdue - a.daysOverdue)
  upcoming.sort((a, b) => a.daysLeft - b.daysLeft)
  // Сортируем и отбираем по прибыли после доплаты остатка: у фактически завершённых
  // объектов, ждущих оплату, факт. прибыль занижена (расходы уже собраны)
  profitRows.sort((a, b) => b.expectedProfit - a.expectedProfit)
  // Должники по смете — отдельным списком, от самого крупного остатка к меньшему
  const awaitingRows = profitRows
    .filter(r => r.receivable > 0)
    .sort((a, b) => b.receivable - a.receivable)
  perMonthRows.sort((a, b) => b.profitPerMonth - a.profitPerMonth)
  // «С учётом ЗП»: те же строки, но отфильтрованные и отсортированные по прибыли с ЗП
  const profitRowsWithSalary = [...profitRows].sort((a, b) => b.expectedProfitWithSalary - a.expectedProfitWithSalary)
  const perMonthRowsWithSalary = [...perMonthRows]
    .filter(r => r.profitPerMonthWithSalary > 0)
    .sort((a, b) => b.profitPerMonthWithSalary - a.profitPerMonthWithSalary)
  inWorkRows.sort((a, b) => b.expected - a.expected)

  return {
    objects: {
      stats,
      // Полное количество — отдельно от обрезанного списка (раньше счётчик показывал максимум 3)
      overdueTotal: overdue.length,
      overdue: overdue.slice(0, TOP),
      upcomingTotal: upcoming.length,
      upcoming: upcoming.slice(0, TOP)
    },
    documents,
    profitability: {
      best: profitRows.filter(r => r.expectedProfit > 0).slice(0, TOP),
      worst: profitRows.filter(r => r.expectedProfit < 0).reverse().slice(0, TOP),
      perMonth: perMonthRows.slice(0, TOP),
      // Тот же расчёт, но с распределённой ЗП (прораб / офис / мастера на ЗП)
      withSalary: {
        best: profitRowsWithSalary.filter(r => r.expectedProfitWithSalary > 0).slice(0, TOP),
        worst: profitRowsWithSalary.filter(r => r.expectedProfitWithSalary < 0).reverse().slice(0, TOP),
        perMonth: perMonthRowsWithSalary.slice(0, TOP),
        totalPayments: salaryAlloc.totals.foreman + salaryAlloc.totals.office + salaryAlloc.totals.master,
        totalAllocated: Array.from(salaryAlloc.byObject.values()).reduce((s, a) => s + a.total, 0),
        unallocated: salaryAlloc.unallocated.foreman + salaryAlloc.unallocated.office + salaryAlloc.unallocated.master,
        allocatedToObjects: profitRows.reduce((s, r) => s + r.salary, 0)
      }
    },
    payments: {
      // Завершённые объекты, которые ждут доплату (недоплаченная часть по смете)
      awaiting: {
        count: awaitingRows.length,
        total: awaitingRows.reduce((s, r) => s + r.receivable, 0),
        list: awaitingRows.slice(0, TOP)
      },
      // Объекты в работе: сколько приходов ещё предстоит получить
      inWork: {
        count: inWorkRows.length,
        total: inWorkRows.reduce((s, r) => s + r.expected, 0),
        list: inWorkRows.slice(0, TOP)
      }
    }
  }
}
