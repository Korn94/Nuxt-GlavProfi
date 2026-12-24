// server/api/works/daily-work/log.get.ts
/**
 * Назначение: Получение журнала изменений подневки (таблица `work_daily_log`).
 * ⚠️ Доступ: право `daily-work.special` (проверяется в мидлваре и в хендлере).
 *
 * @query { limit?: number, offset?: number } — пагинация (limit по умолчанию 100, макс. 500)
 * @returns { Array<{
 *   id, workId, action, contractorType, contractorId, objectId, objectName,
 *   workDate, amount, changes, createdAt,
 *   userId, userName, workerName, masterName, subcontractorName
 * }> } — записи журнала, отсортированные по времени (новые сверху)
 */

import { defineEventHandler, getQuery, createError } from 'h3'
import { db } from '../../../db'
import { workDailyLog, users, workers, masters, subcontractors, objects } from '../../../db/schema'
import { eq, and, desc } from 'drizzle-orm'
import { hasUserPermission } from '../../../utils/permissions'

export default defineEventHandler(async (event) => {
  const user = (event.context as { user?: any }).user
  if (!user) throw createError({ statusCode: 401, message: 'Пользователь не аутентифицирован' })
  if (!(await hasUserPermission(user, 'daily-work', 'special'))) {
    throw createError({ statusCode: 403, message: 'Нет права на спец. операции подневки (журнал изменений)' })
  }

  const query = getQuery<{ limit?: string; offset?: string }>(event)
  const limit = Math.min(Math.max(parseInt(query.limit || '100', 10) || 100, 1), 500)
  const offset = Math.max(parseInt(query.offset || '0', 10) || 0, 0)

  const rows = await db
    .select({
      id: workDailyLog.id,
      workId: workDailyLog.workId,
      action: workDailyLog.action,
      contractorType: workDailyLog.contractorType,
      contractorId: workDailyLog.contractorId,
      objectId: workDailyLog.objectId,
      objectName: objects.name,
      workDate: workDailyLog.workDate,
      amount: workDailyLog.amount,
      changes: workDailyLog.changes,
      createdAt: workDailyLog.createdAt,
      userId: workDailyLog.userId,
      userName: users.name,
      workerName: workers.name,
      masterName: masters.name,
      subcontractorName: subcontractors.name
    })
    .from(workDailyLog)
    .leftJoin(users, eq(workDailyLog.userId, users.id))
    .leftJoin(objects, eq(workDailyLog.objectId, objects.id))
    .leftJoin(
      workers,
      and(
        eq(workDailyLog.contractorId, workers.id),
        eq(workDailyLog.contractorType, 'worker')
      )
    )
    .leftJoin(
      masters,
      and(
        eq(workDailyLog.contractorId, masters.id),
        eq(workDailyLog.contractorType, 'master')
      )
    )
    .leftJoin(
      subcontractors,
      and(
        eq(workDailyLog.contractorId, subcontractors.id),
        eq(workDailyLog.contractorType, 'subcontractor')
      )
    )
    .orderBy(desc(workDailyLog.createdAt))
    .limit(limit)
    .offset(offset)

  return rows
})