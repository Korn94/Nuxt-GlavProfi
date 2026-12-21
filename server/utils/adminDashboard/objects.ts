// server/utils/adminDashboard/objects.ts
/**
 * Сводка по объектам: статусы, просроченные и ближайшие по сроку, документы, прибыльность.
 * Всё считается одним проходом по спискам из БД (без N+1, без выгрузки смет/операций).
 */
import { eq, sql } from 'drizzle-orm'
import { db } from '../../db'
import { objects, objectContracts, objectInvoices, objectActs, objectBudget, materials, foremans } from '../../db/schema'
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

/** Timestamp начала дня из строки даты БД ('YYYY-MM-DD' или 'YYYY-MM-DD HH:mm:ss') */
const dayStartMs = (value?: string | null): number => {
  if (!value) return NaN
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

export async function getObjectsBlock() {
  const [objectRows, foremanRows, contractRows, invoiceRows, actRows, materialRows, budgetRows] = await Promise.all([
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
      total: sql<string>`COALESCE(SUM(${materials.amount}), 0)`
    }).from(materials).groupBy(materials.objectId, materials.type),
    // Смета объекта (итог по object_budget) — для расчёта остатка к доплате
    db.select({
      objectId: objectBudget.objectId,
      total: sql<string>`COALESCE(SUM(${objectBudget.amount}), 0)`
    }).from(objectBudget).groupBy(objectBudget.objectId)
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
        const row = {
          id, name: obj.name, status: obj.status, income, profit, margin,
          budget, receivable, expectedProfit,
          completedDate: obj.completedDate ?? null
        }
        profitRows.push(row)

        // Топ по прибыли в месяц: нормализуем по длительности объекта
        const months = objectDurationMonths(obj)
        if (months !== null && expectedProfit > 0) {
          const perMonth = profitabilityPerMonth({ expectedProfit, margin, months })
          if (perMonth.profitPerMonth > 0) {
            perMonthRows.push({ ...row, months, ...perMonth })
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
      perMonth: perMonthRows.slice(0, TOP)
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
