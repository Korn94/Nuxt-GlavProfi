// server/api/works/[id]/index.delete.ts
/**
 * Назначение: Удаление работы + восстановление балансов контрагента и объекта
 * ⚠️ Требует право `canDeleteRecords` (проверяется в мидлваре)
 * 
 * Логика:
 * - Баланс контрагента возвращается ТОЛЬКО если работа была принята (paid = true)
 * - Агрегаты объекта корректируются ТОЛЬКО при paid = true
 * - Всё в одной транзакции с атомарными SQL-обновлениями
 * - Журнал подневки пишется ВНУТРИ транзакции и ДО удаления записи `works`:
 *   у work_daily_log.work_id есть FK на works.id, вставка после COMMIT упала бы
 *   с ER_NO_REFERENCED_ROW_2. После tx.delete срабатывает ON DELETE SET NULL —
 *   журнал переживает удаление подневки (остаются снапшот-поля + changes).
 * 
 * @param {string} id — ID работы (из пути)
 * @returns { message: string, deletedWork: Work }
 */

import { defineEventHandler, getRouterParam, createError } from 'h3'
import { db } from '../../../db'
import { works, masters, workers, foremans, objects } from '../../../db/schema'
import { eq, sql } from 'drizzle-orm'
import { logDailyWork, buildDeletionSnapshot } from '../../../utils/workDailyLog'
import { hasUserPermission, type DbUser } from '../../../utils/permissions'
import { guardWorkRow } from '../../../utils/financeGuard'
import { notifyObjectChanged } from '../../../socket/handlers/objects'

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, message: 'ID работы обязателен' })
  
  const workId = parseInt(id)

  // Получаем работу ПЕРЕД транзакцией (read-only)
  const [deletedWork] = await db.select().from(works).where(eq(works.id, workId))
  if (!deletedWork) throw createError({ statusCode: 404, message: 'Работа не найдена' })

  // 🕒 Подневка: право `daily-work.edit` разрешает удалять ТОЛЬКО подённые
  // записи (прораб редактирует день, заменяя назначения). «Объёмные» работы
  // удаляются только по праву `works.delete`.
  const user = event.context.user as DbUser | undefined
  const canDeleteWorks = user ? await hasUserPermission(user, 'works', 'delete') : false

  if (!canDeleteWorks) {
    const canEditDaily = user ? await hasUserPermission(user, 'daily-work', 'edit') : false
    if (!canEditDaily || deletedWork.workSource !== 'daily') {
      throw createError({ statusCode: 403, message: 'Доступ запрещён. Требуется право: works.delete' })
    }

    // Оплаченную подёнку удалять нельзя — сначала снять оплату (это уже финконтур).
    if (deletedWork.paid) {
      throw createError({ statusCode: 403, message: 'Оплаченную подневку удаляет только финансовая роль' })
    }
  }

  // ✅ Все изменения в одной транзакции
  await db.transaction(async (tx) => {
    // 🔄 1. Восстанавливаем баланс контрагента — ТОЛЬКО если работа была принята (paid = true)
    if (
      deletedWork.paid &&
      deletedWork.contractorType &&
      deletedWork.contractorId
    ) {
      const ContractorModel =
        deletedWork.contractorType === 'master' ? masters :
        deletedWork.contractorType === 'worker' ? workers :
        deletedWork.contractorType === 'foreman' ? foremans : null

      if (ContractorModel) {
        // ✅ Атомарное обновление: SQL сам прибавит к текущему балансу
        await tx.update(ContractorModel)
          .set({ balance: sql`balance + ${deletedWork.workerAmount}` })
          .where(eq(ContractorModel.id, deletedWork.contractorId))
      }
    }

    // 🔄 2. Обновляем агрегаты объекта — ТОЛЬКО если работа была принята (paid = true)
    if (deletedWork.paid && deletedWork.objectId) {
      // ✅ Атомарное обновление через SQL (без чтения в JS)
      // GREATEST(0, ...) защита от ухода в минус при рассинхроне данных
      await tx.update(objects)
        .set({
          totalWorks: sql`GREATEST(0, total_works - ${deletedWork.workerAmount})`,
          totalBalance: sql`total_income - GREATEST(0, total_works - ${deletedWork.workerAmount})`
        })
        .where(eq(objects.id, deletedWork.objectId))
    }

    // 📝 3. Журнал изменений подневки: фиксируем удаление ДО tx.delete
    //    (только для подневки — фильтр внутри logDailyWork).
    await logDailyWork(
      event,
      'deleted',
      deletedWork,
      buildDeletionSnapshot(deletedWork),
      tx
    )

    // 🗑️ 4. Удаляем запись работы
    //    ON DELETE SET NULL по FK обнулит work_id у строки журнала —
    //    журнал переживает удаление подневки (остаются снапшот-поля + changes)
    await tx.delete(works).where(eq(works.id, workId))
  })

  // Realtime: работа удалена → операции/финансы объекта изменились
  await notifyObjectChanged({
    objectIds: [deletedWork.objectId],
    entity: 'work',
    action: 'deleted'
  })

  return {
    message: 'Работа успешно удалена',
    deletedWork: guardWorkRow(event, deletedWork)
  }
})
