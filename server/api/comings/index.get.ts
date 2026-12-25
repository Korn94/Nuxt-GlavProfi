// server/api/comings/index.get.ts
/**
 * Назначение: Получение списка приходов (поступлений средств) с фильтрацией по дате
 * ⚠️ Требует право `canViewFinance` (проверяется в мидлваре)
 *
 * Постранично: limit (по умолчанию 50, максимум 200) + offset (по умолчанию 0).
 * Сортировка: сначала новые (по дате операции, при равных датах — по id).
 *
 * @query { startDate?: string, endDate?: string, limit?: number, offset?: number }
 * @returns { comings: Coming[], total: number } — записи приходов (от новых к старым)
 *   и общее количество под фильтры (для «дозагрузки» на клиенте)
 */

import { defineEventHandler, getQuery, createError } from 'h3'
import { db } from '../../db'
import { comings } from '../../db/schema'
import { and, gte, lte, desc, count } from 'drizzle-orm'
import { normalizeListLimit, normalizeListOffset } from '../../utils/pagination'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const query = getQuery(event)
  const filters = []

  // Фильтрация по дате
  if (query.startDate) {
    const startDate = new Date(query.startDate as string)
    if (isNaN(startDate.getTime())) throw createError({ statusCode: 400, message: 'Неверный формат startDate' })
    filters.push(gte(comings.operationDate, startDate))
  }
  if (query.endDate) {
    const endDate = new Date(query.endDate as string)
    if (isNaN(endDate.getTime())) throw createError({ statusCode: 400, message: 'Неверный формат endDate' })
    filters.push(lte(comings.operationDate, endDate))
  }

  const where = filters.length > 0 ? and(...filters) : undefined
  const limit = normalizeListLimit(query.limit)
  const offset = normalizeListOffset(query.offset)

  const [countRow, rows] = await Promise.all([
    db.select({ value: count() }).from(comings).where(where),

    db.select()
      .from(comings)
      .where(where)
      // id — стабильный tie-breaker: без него записи с одинаковой датой могут
      // «гулять» между страницами (дубли / пропуски при дозагрузке по offset)
      .orderBy(desc(comings.operationDate), desc(comings.id))
      .limit(limit)
      .offset(offset)
  ])

  return {
    comings: rows,
    total: Number(countRow[0]?.value ?? 0)
  }
})
