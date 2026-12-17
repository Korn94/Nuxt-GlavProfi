// server/api/invoices/next-number.get.ts
/**
 * 🔢 GET /api/invoices/next-number?date=YYYY-MM-DD
 *
 * Подсказка для формы нового счёта: следующий номер в формате ДДММГГ/N.
 * Счёт не создаётся.
 *
 * @returns { number: string }
 */
import { defineEventHandler, getQuery } from 'h3'
import { InvoiceService } from '../../services/invoices/service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const date = query.date?.toString() || null
  const number = await InvoiceService.nextNumber(date)
  return { number }
})
