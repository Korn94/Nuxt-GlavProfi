// server/utils/contractorTables.ts
/**
 * 👥 Единая карта таблиц контрагентов по типу.
 *
 * Зачем: типы контрагентов «размазаны» по таблицам (masters, workers, foremans,
 * offices, subcontractors). Здесь — один источник истины для сопоставления
 * «тип → таблица», чтобы новые типы (например, подрядчик) подключались в одном месте.
 */
import { masters, workers, foremans, offices, subcontractors } from '../db/schema'

/** Все таблицы контрагентов */
export const CONTRACTOR_TABLES = {
  master: masters,
  worker: workers,
  foreman: foremans,
  office: offices,
  subcontractor: subcontractors
} as const

/** Типы-исполнители: на них назначаются работы, у них есть баланс и подневка */
export const WORK_CONTRACTOR_TABLES = {
  master: masters,
  worker: workers,
  subcontractor: subcontractors
} as const

export const WORK_CONTRACTOR_TYPES = ['master', 'worker', 'subcontractor'] as const

export type WorkContractorType = typeof WORK_CONTRACTOR_TYPES[number]

export function isWorkContractorType(type: unknown): type is WorkContractorType {
  return typeof type === 'string' && (WORK_CONTRACTOR_TYPES as readonly string[]).includes(type)
}

/** Таблица исполнителя по типу (или null, если тип не является исполнителем) */
export function getWorkContractorTable(type?: string | null) {
  if (!type) return null
  return (WORK_CONTRACTOR_TABLES as Record<string, any>)[type] ?? null
}
