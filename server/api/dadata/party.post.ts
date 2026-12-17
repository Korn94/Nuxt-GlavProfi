// server/api/dadata/party.post.ts
/**
 * 🏢 POST /api/dadata/party
 *
 * Назначение: прокси к DaData `findById/party` — реквизиты организации/ИП
 * по ИНН или ОГРН для формы счёта. API-ключ остаётся на сервере.
 *
 * ⚠️ Доступ только администраторам (см. server/middleware/auth.ts → '/api/dadata').
 *
 * @body { query: string } — ИНН (10/12 цифр) или ОГРН/ОГРНИП (13/15 цифр)
 * @returns { buyer: DadataBuyerRequisites }
 */
import { defineEventHandler, readBody, createError } from 'h3'
import { findPartyRequisites } from '../../services/dadata/party'

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null)
  const query = String(body?.query ?? '').trim()
  if (!query) {
    throw createError({ statusCode: 400, message: 'Укажите ИНН или ОГРН' })
  }

  const apiKey = String(useRuntimeConfig(event).dadata?.apiKey || '')
  const buyer = await findPartyRequisites(query, apiKey)

  return { buyer }
})
