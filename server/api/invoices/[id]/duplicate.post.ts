// server/api/invoices/[id]/duplicate.post.ts
/**
 * 🧾 POST /api/invoices/:id/duplicate — копия счёта.
 *
 * Создаёт черновик с новым номером на сегодняшнюю дату.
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

  const user = event.context.user as { id?: number } | undefined
  const invoice = await InvoiceService.duplicate(id, user?.id ?? null)

  return { invoice }
})
