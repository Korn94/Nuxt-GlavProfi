// server/api/invoices/index.get.ts
/**
 * 🧾 GET /api/invoices — список счетов на оплату.
 *
 * ⚠️ Доступ только администраторам (см. server/middleware/auth.ts → '/api/invoices').
 *
 * @query status?  draft|issued|sent|paid|cancelled
 * @query year?    YYYY — фильтр по году даты счёта
 * @query q?       поиск по номеру, покупателю или ИНН
 * @returns { invoices: InvoiceListItemDTO[] }
 */
import { defineEventHandler, getQuery } from 'h3'
import { InvoiceService } from '../../services/invoices/service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  const invoices = await InvoiceService.list({
    status: query.status?.toString() || null,
    year: query.year?.toString() || null,
    q: query.q?.toString() || null,
  })

  return { invoices }
})
