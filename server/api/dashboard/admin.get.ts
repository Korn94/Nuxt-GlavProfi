// server/api/dashboard/admin.get.ts
/**
 * Назначение: Единая сводка для главной страницы администратора (/cabinet/dashboard).
 * Заменяет набор тяжёлых запросов (все операции, все объекты, все контрагенты),
 * которые раньше агрегировались на клиенте.
 * ⚠️ Доступ только для роли admin (правило '/api/dashboard' в server/middleware/auth.ts)
 *
 * @query { startDate?: 'YYYY-MM-DD', endDate?: 'YYYY-MM-DD' } — период (по умолчанию текущий месяц).
 *   Конец периода включительный (до 23:59:59.999).
 * @returns { period, finance (+prev), categories, trend, yearCompare, objects, documents,
 *            profitability, payments, contractors, tasks, recentOperations }
 */

import { defineEventHandler, getQuery, createError } from 'h3'
import { getFinance, getCategories, getTrend, getYearCompare, getRecentOperations } from '../../utils/adminDashboard/finance'
import { getObjectsBlock } from '../../utils/adminDashboard/objects'
import { getContractors } from '../../utils/adminDashboard/contractors'
import { getTasks } from '../../utils/adminDashboard/tasks'
import { DATE_RE, DAY_MS, parseDayEnd, parseDayStart, toYmd } from '../../utils/adminDashboard/shared'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и роль admin проверены мидлваром
  const query = getQuery(event)
  const now = new Date()

  const startRaw = typeof query.startDate === 'string' ? query.startDate : ''
  const endRaw = typeof query.endDate === 'string' ? query.endDate : ''

  if ((startRaw && !DATE_RE.test(startRaw)) || (endRaw && !DATE_RE.test(endRaw))) {
    throw createError({ statusCode: 400, message: 'Неверный формат даты (ожидается YYYY-MM-DD)' })
  }

  const from = startRaw ? parseDayStart(startRaw) : new Date(now.getFullYear(), now.getMonth(), 1)
  const to = endRaw ? parseDayEnd(endRaw) : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)

  if (from > to) {
    throw createError({ statusCode: 400, message: 'Начало периода позже его конца' })
  }

  // Предыдущий период той же длины, примыкающий к текущему
  const lengthDays = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1)
  const prevTo = new Date(from.getTime() - 1)
  const prevFrom = new Date(from.getFullYear(), from.getMonth(), from.getDate() - lengthDays, 0, 0, 0, 0)

  const userId = Number(event.context.user?.id || 0)

  const [finance, prevFinance, categories, trend, yearCompare, objectsBlock, contractors, tasks, recentOperations] =
    await Promise.all([
      getFinance(from, to),
      getFinance(prevFrom, prevTo),
      getCategories(from, to),
      getTrend(to),
      getYearCompare(now),
      getObjectsBlock(),
      getContractors(),
      getTasks(userId),
      getRecentOperations()
    ])

  return {
    generatedAt: new Date().toISOString(),
    period: {
      startDate: toYmd(from),
      endDate: toYmd(to),
      prevStartDate: toYmd(prevFrom),
      prevEndDate: toYmd(prevTo)
    },
    finance: { ...finance, prev: prevFinance },
    categories,
    trend,
    yearCompare,
    objects: objectsBlock.objects,
    documents: objectsBlock.documents,
    profitability: objectsBlock.profitability,
    payments: objectsBlock.payments,
    contractors,
    tasks,
    recentOperations
  }
})
