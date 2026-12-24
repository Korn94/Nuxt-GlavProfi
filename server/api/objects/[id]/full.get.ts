// server/api/objects/[id]/full.get.ts
/**
 * Назначение: Получение полных данных объекта (финансы, материалы, документы, смета)
 * ⚠️ Требует право `canViewObjects` (проверяется в мидлваре)
 * 
 * @param {string} id — ID объекта (из пути)
 * @query { view?: 'all' } — сводный режим по всем объектам организации
 *   (возвращает totals, groupObjects и documentsByObject для вкладки «Все объекты»).
 * @returns { ObjectFull } — объект со всеми связанными данными и рассчитанными финансами
 */

import { defineEventHandler, getRouterParam, getQuery, createError } from 'h3'
import { db } from '../../../db'
import {
  objects, foremans, comings, works, materials,
  objectBudget, objectInvoices, objectContracts, objectActs,
  subcontractAgreements
} from '../../../db/schema'
import { eq, inArray, and, sum, count } from 'drizzle-orm'
import { calculateObjectFinance } from '../../../utils/calculateObjectFinance'
import { getObjectGroupContext } from '../../../utils/objectGroupFinance'
import { guardObjectFullPayload } from '../../../utils/financeGuard'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const id = Number(getRouterParam(event, 'id'))
  if (isNaN(id)) throw createError({ statusCode: 400, message: 'Неверный ID' })

  const [objectWithForeman] = await db
    .select({ object: objects, foreman: foremans })
    .from(objects)
    .leftJoin(foremans, eq(objects.foremanId, foremans.id))
    .where(eq(objects.id, id))

  if (!objectWithForeman?.object) throw createError({ statusCode: 404, message: 'Объект не найден' })

  const currentObject = objectWithForeman.object
  const foreman = objectWithForeman.foreman
  const query = getQuery(event)
  const viewAll = query.view === 'all'

  // Хелпер для конвертации amount
  const withAmount = <T extends { amount?: string | number }>(items: T[]) =>
    items.map(i => ({ ...i, amount: typeof i.amount === 'string' ? parseFloat(i.amount) : i.amount }))

  // Вкладка «Подрядчики»: пока договоров субподряда на объекте нет — она
  // серая (неактивная на вид); после добавления становится обычной.
  const [subcontractCountRow] = await db
    .select({ value: count() })
    .from(subcontractAgreements)
    .where(eq(subcontractAgreements.objectId, id))
  const subcontractAgreementsCount = Number(subcontractCountRow?.value || 0)

  // ═══════════════════════════════════════════════════════════════
  // Сводный режим: все объекты организации
  // ═══════════════════════════════════════════════════════════════
  if (viewAll && currentObject.groupId) {
    const context = await getObjectGroupContext(currentObject.groupId)

    if (context) {
      const objectIds = context.objects.map(o => o.id)

      const [budgetItems, acts, invoices, contracts, materialsList] = await Promise.all([
        db.select().from(objectBudget).where(inArray(objectBudget.objectId, objectIds)),
        db.select().from(objectActs).where(inArray(objectActs.objectId, objectIds)),
        db.select().from(objectInvoices).where(inArray(objectInvoices.objectId, objectIds)),
        db.select().from(objectContracts).where(inArray(objectContracts.objectId, objectIds)),
        db.select().from(materials).where(inArray(materials.objectId, objectIds))
      ])

      const byObject = <T extends { objectId: number }>(rows: T[]) => {
        const map = new Map<number, T[]>()
        for (const row of rows) {
          const objectId = Number(row.objectId)
          const list = map.get(objectId) || []
          list.push(row)
          map.set(objectId, list)
        }
        return map
      }

      const budgetMap = byObject(budgetItems)
      const actsMap = byObject(acts)
      const invoicesMap = byObject(invoices)
      const contractsMap = byObject(contracts)

      const documentsByObject = context.objects.map(object => {
        const objectContractsList = contractsMap.get(object.id) || []
        return {
          object,
          contract: objectContractsList[0] || null,
          contracts: objectContractsList,
          budget: withAmount(budgetMap.get(object.id) || []),
          acts: withAmount(actsMap.get(object.id) || []),
          invoices: withAmount(invoicesMap.get(object.id) || [])
        }
      })

      const totals = context.totals

      return guardObjectFullPayload(event, {
        ...currentObject,
        foreman,
        scope: 'group',
        group: context.group,
        groupObjects: context.objects,
        totals,
        finances: {
          totalIncome: totals.totalIncome,
          totalWorks: totals.totalWorks,
          totalBalance: totals.totalBalance
        },
        materialIncoming: totals.materialIncoming,
        materialOutgoing: totals.materialOutgoing,
        materialBalance: totals.materialBalance,
        budget: withAmount(budgetItems),
        invoices: withAmount(invoices),
        contracts,
        contract: contractsMap.get(id)?.[0] || null,
        materials: withAmount(materialsList),
        acts: withAmount(acts),
        documentsByObject,
        subcontractAgreementsCount
      })
    }
  }

  // Агрегация: приходы
  const [incomeResult] = await db
    .select({ totalIncome: sum(comings.amount).mapWith(Number) })
    .from(comings)
    .where(eq(comings.objectId, id))

  // Агрегация: оплаченные работы
  const [worksResult] = await db
    .select({ totalWorks: sum(works.workerAmount).mapWith(Number) })
    .from(works)
    .where(and(eq(works.objectId, id), eq(works.paid, true)))

  const totalIncome = Number(incomeResult?.totalIncome || 0)
  const totalWorks = Number(worksResult?.totalWorks || 0)

  // Материалы
  const materialsList = await db.select().from(materials).where(eq(materials.objectId, id))
  const materialIncoming = materialsList.filter(m => m.type === 'incoming').reduce((s, m) => s + (typeof m.amount === 'string' ? parseFloat(m.amount) : m.amount), 0)
  const materialOutgoing = materialsList.filter(m => m.type === 'outgoing').reduce((s, m) => s + (typeof m.amount === 'string' ? parseFloat(m.amount) : m.amount), 0)

  // Расчёт финансов
  const finance = calculateObjectFinance({ totalIncome, totalWorks, materialIncoming, materialOutgoing })

  // Связанные данные
  const budgetItems = await db.select().from(objectBudget).where(eq(objectBudget.objectId, id))
  const acts = await db.select().from(objectActs).where(eq(objectActs.objectId, id))
  const invoices = await db.select().from(objectInvoices).where(eq(objectInvoices.objectId, id))
  const [contract] = await db.select().from(objectContracts).where(eq(objectContracts.objectId, id))

  return guardObjectFullPayload(event, {
    ...objectWithForeman.object,
    scope: 'object',
    foreman: objectWithForeman.foreman,
    finances: { totalIncome, totalWorks, totalBalance: finance.totalBalance },
    materialIncoming,
    materialOutgoing,
    materialBalance: finance.materialBalance,
    budget: withAmount(budgetItems),
    invoices: withAmount(invoices),
    contract: contract || null,
    materials: withAmount(materialsList),
    contractType: contract?.type || 'unassigned',
    acts: withAmount(acts),
    subcontractAgreementsCount
  })
})
