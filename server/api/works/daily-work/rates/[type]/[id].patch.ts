// server/api/works/daily-work/rates/[type]/[id].patch.ts
/**
 * Назначение: Изменение подневной ставки сотрудника (master/worker).
 * ⚠️ Доступ: право `daily-work.special` (проверяется в мидлваре).
 *
 * @param {string} type — тип сотрудника: 'master' | 'worker' | 'subcontractor'
 * @param {string} id — ID сотрудника
 * @body { dailyRate: number } — ставка ₽/день (>= 0); 0 скрывает сотрудника из подневки
 * @returns {{ type: 'master'|'worker'|'subcontractor', id: number, name: string, dailyRate: number }}
 */

import { defineEventHandler, getRouterParam, readBody, createError } from 'h3'
import { ContractorService } from '../../../../../services/contractors'
import { ContractorNotFoundError } from '~/types/contractors'
import type { ContractorType } from '~/types/contractors'

/** Ставки есть только у исполнителей: мастеров, рабочих и подрядчиков */
const RATE_TYPES: ContractorType[] = ['master', 'worker', 'subcontractor']

export default defineEventHandler(async (event) => {
  // ✅ Авторизация и права уже проверены мидлваром
  const type = getRouterParam(event, 'type') as ContractorType
  const id = parseInt(getRouterParam(event, 'id') || '0', 10)
  const body = await readBody<{ dailyRate?: unknown }>(event)

  if (!RATE_TYPES.includes(type)) {
    throw createError({ statusCode: 400, message: 'Ставки доступны только для master, worker и subcontractor' })
  }

  if (!id || id <= 0) {
    throw createError({ statusCode: 400, message: 'Неверный ID сотрудника' })
  }

  const rawRate = body?.dailyRate
  const dailyRate = typeof rawRate === 'string' && rawRate.trim() !== ''
    ? Number(rawRate)
    : rawRate

  if (typeof dailyRate !== 'number' || !Number.isFinite(dailyRate) || dailyRate < 0) {
    throw createError({ statusCode: 400, message: 'Ставка должна быть числом ≥ 0' })
  }

  try {
    const contractor = await ContractorService.update(type, id, { dailyRate: dailyRate.toFixed(2) })
    return {
      type,
      id: Number(contractor.id),
      name: contractor.name,
      dailyRate: Number(contractor.dailyRate ?? dailyRate)
    }
  } catch (error: any) {
    if (error instanceof ContractorNotFoundError) {
      throw createError({ statusCode: 404, message: error.message })
    }
    console.error(`Ошибка обновления ставки (${type}/${id}):`, error)
    throw createError({ statusCode: 400, message: error.message || 'Не удалось обновить ставку' })
  }
})
