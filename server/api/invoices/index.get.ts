// server/api/invoices/index.get.ts
/**
 * 🧾 GET /api/invoices — список счетов на оплату (постранично).
 *
 * ⚠️ Доступ только администраторам (см. server/middleware/auth.ts → '/api/invoices').
 *
 * @query status?  draft|issued|sent|paid|cancelled
 * @query year?    YYYY — фильтр по году даты счёта
 * @query q?       поиск по номеру, покупателю или ИНН
 * @query limit?   размер страницы (по умолчанию 50, максимум 200)
 * @query offset?  смещение (по умолчанию 0)
 * @returns { invoices: InvoiceListItemDTO[], total: number }
 */
import { defineEventHandler, getQuery } from 'h3'
import { InvoiceService } from '../../services/invoices/service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  const result = await InvoiceService.list({
    status: query.status?.toString() || null,
    year: query.year?.toString() || null,
    q: query.q?.toString() || null,
    limit: query.limit?.toString() || null,
    offset: query.offset?.toString() || null,
  })

  return { invoices: result.items, total: result.total }
})
