// server/api/invoices/[id]/status.post.ts
/**
 * 🧾 POST /api/invoices/:id/status — смена статуса счёта.
 *
 * @body { status: 'draft'|'issued'|'sent'|'paid'|'cancelled' }
 * @returns { invoice: InvoiceDTO }
 */
import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { InvoiceService } from '../../../services/invoices/service'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID счёта' })
  }

  const body = await readBody(event).catch(() => null)
  const invoice = await InvoiceService.setStatus(id, body?.status)

  return { invoice }
})
