// server/api/invoices/index.post.ts
/**
 * 🧾 POST /api/invoices — создание счёта на оплату.
 *
 * Номер генерируется автоматически (ДДММГГ/N), если не передан.
 * Реквизиты поставщика/банка подставляются сервером из справочника
 * (sellerKey + bankKey), суммы пересчитываются на сервере.
 *
 * @body InvoiceInput
 * @returns { invoice: InvoiceDTO }
 */
import { defineEventHandler, readBody, createError } from 'h3'
import { InvoiceService } from '../../services/invoices/service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null)
  if (!body || typeof body !== 'object') {
    throw createError({ statusCode: 400, message: 'Некорректное тело запроса' })
  }

  const user = event.context.user as { id?: number } | undefined
  const invoice = await InvoiceService.create(body, user?.id ?? null)

  return { invoice }
})
