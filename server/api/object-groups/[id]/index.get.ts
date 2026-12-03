// server/api/object-groups/[id]/index.get.ts
/**
 * Назначение: Организация с объектами, финансами по каждому объекту и общими итогами.
 * ⚠️ Требует право `objects.view` (проверяется в мидлваре).
 */

import { defineEventHandler, getRouterParam, createError } from 'h3'
import { getObjectGroupContext } from '../../../utils/objectGroupFinance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, message: 'Некорректный ID организации' })
  }

  const context = await getObjectGroupContext(id)
  if (!context) {
    throw createError({ statusCode: 404, message: 'Организация не найдена' })
  }

  return context
})
