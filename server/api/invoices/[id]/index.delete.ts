// server/api/invoices/[id]/index.delete.ts
/**
 * 🧾 DELETE /api/invoices/:id — удаление счёта.
 *
 * Вместе со счётом удаляются позиции и строка синхронизации в object_invoices.
 *
 * @returns { message: string, id: number }
 */
import { defineEventHandler, getRouterParam, createError } from 'h3'
import { InvoiceService } from '../../../services/invoices/service'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID счёта' })
  }

  await InvoiceService.delete(id)
  return { message: 'Счёт удалён', id }
})
