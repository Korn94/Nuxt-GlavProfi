// server/api/invoices/[id]/index.put.ts
/**
 * 🧾 PUT /api/invoices/:id — обновление счёта (частичное).
 *
 * Меняются только переданные поля; позиции заменяются целиком, если передан items.
 * Суммы пересчитываются сервером, синхронизация с объектом обновляется.
 *
 * @body InvoiceInput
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
  if (!body || typeof body !== 'object') {
    throw createError({ statusCode: 400, message: 'Некорректное тело запроса' })
  }

  const invoice = await InvoiceService.update(id, body)
  return { invoice }
})
