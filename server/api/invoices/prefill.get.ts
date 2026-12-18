// server/api/invoices/prefill.get.ts
/**
 * 🧾 GET /api/invoices/prefill?objectId=… — данные для предзаполнения счёта по объекту.
 *
 * Используется редактором счёта при открытии `/cabinet/invoices/new?objectId=…`
 * (кнопка «Выставить счёт» в разделе «Документы» объекта).
 *
 * Отдаёт только то, что уже есть в объекте и его организации:
 * - объект (id, название, адрес, статус) — для привязки и синхронизации;
 * - ИНН организации (object_groups.inn) — по нему редактор сам подтянет
 *   реквизиты покупателя из DaData;
 * - договор объекта (номер/дата) — для полей «Договор № / Дата договора».
 *
 * ⚠️ Доступ только администраторам (см. server/middleware/auth.ts → '/api/invoices').
 *
 * @query objectId — ID объекта (обязателен)
 * @returns InvoiceObjectPrefill
 */
import { defineEventHandler, getQuery, createError } from 'h3'
import { db } from '../../db'
import { objects, objectGroups, objectContracts } from '../../db/schema'
import { eq } from 'drizzle-orm'
import type { InvoiceObjectPrefill } from 'shared/types/invoices'

/** Datetime из БД (Date или строка) → 'YYYY-MM-DD' */
function ymd(value: unknown): string | null {
  if (!value) return null
  if (value instanceof Date) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null
}

export default defineEventHandler(async (event): Promise<InvoiceObjectPrefill> => {
  const query = getQuery(event)
  const objectId = Number(query.objectId)
  if (!Number.isInteger(objectId) || objectId <= 0) {
    throw createError({ statusCode: 400, message: 'Некорректный ID объекта' })
  }

  const [row] = await db
    .select({ object: objects, group: objectGroups })
    .from(objects)
    .leftJoin(objectGroups, eq(objects.groupId, objectGroups.id))
    .where(eq(objects.id, objectId))
    .limit(1)

  if (!row?.object) {
    throw createError({ statusCode: 404, message: 'Объект не найден' })
  }

  const [contract] = await db
    .select()
    .from(objectContracts)
    .where(eq(objectContracts.objectId, objectId))
    .limit(1)

  return {
    object: {
      id: Number(row.object.id),
      name: row.object.name,
      address: row.object.address || null,
      status: row.object.status,
    },
    buyer: {
      inn: row.group?.inn ? String(row.group.inn).trim() || null : null,
    },
    contract: contract
      ? {
          number: contract.number ? String(contract.number).trim() || null : null,
          date: ymd(contract.date),
          type: contract.type || null,
          status: contract.status || null,
        }
      : null,
  }
})
