// server/api/invoices/[id]/index.get.ts
/**
 * 🧾 GET /api/invoices/:id — полный счёт с позициями.
 *
 * @returns { invoice: InvoiceDTO }
 */
import { defineEventHandler, getRouterParam, createError } from 'h3'
import { InvoiceService } from '../../../services/invoices/service'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID счёта' })
  }

  const invoice = await InvoiceService.getById(id)
  if (!invoice) {
    throw createError({ statusCode: 404, message: 'Счёт не найден' })
  }

  return { invoice }
})
