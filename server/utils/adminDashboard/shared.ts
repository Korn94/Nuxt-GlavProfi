// server/utils/adminDashboard/shared.ts
/**
 * Общие хелперы сводки администратора (/api/dashboard/admin).
 * ⚠️ Лежит в подкаталоге utils — Nitro не делает авто-импорт, импортируем явно.
 */
import { and, gte, lte } from 'drizzle-orm'

export const DAY_MS = 86_400_000
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export const pad = (n: number) => String(n).padStart(2, '0')
export const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const num = (v: unknown) => Number(v ?? 0) || 0

/** Начало дня (локальное время сервера) из строки YYYY-MM-DD */
export function parseDayStart(value: string): Date {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y!, m! - 1, d!, 0, 0, 0, 0)
}

/** Конец дня (включительно) из строки YYYY-MM-DD */
export function parseDayEnd(value: string): Date {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y!, m! - 1, d!, 23, 59, 59, 999)
}

/** Условие «дата в периоде» для произвольной колонки */
export const inRange = (column: any, from: Date, to: Date) => and(gte(column, from), lte(column, to))

/**
 * Служебные объекты, которые не считаем проектами в блоках дашборда админа
 * (статистика объектов, документы, сроки, прибыльность):
 *  - «ГлавПрофи» — объект-«копилка» нашей компании (чеки на инструмент/хозрасходы);
 *  - «Рыба» — объект с изначально неверно заведёнными финансами (править данные
 *    не стали, поэтому просто скрываем его из сводки).
 * Финансовые итоги (приходы/расходы/категории/тренд) при этом не меняются.
 */
export const INTERNAL_OBJECT_NAMES = ['главпрофи', 'рыба']
export const isInternalObject = (name?: string | null): boolean =>
  !!name && INTERNAL_OBJECT_NAMES.includes(name.trim().toLowerCase())

export type ContractorKind = 'master' | 'worker' | 'foreman' | 'office' | 'subcontractor'

const CONTRACTOR_FALLBACK: Record<ContractorKind, string> = {
  master: 'Неизвестный мастер',
  worker: 'Неизвестный рабочий',
  foreman: 'Неизвестный прораб',
  office: 'Неизвестный офис',
  subcontractor: 'Неизвестный подрядчик'
}

/** Имя контрагента расхода по его типу и результатам join-ов (fallback — если запись не найдена) */
export function resolveContractorName(input: {
  contractorType?: string | null
  masterName?: string | null
  workerName?: string | null
  foremanName?: string | null
  officeName?: string | null
  subcontractorName?: string | null
}): string | null {
  const type = input.contractorType as ContractorKind | null | undefined
  if (!type || !(type in CONTRACTOR_FALLBACK)) return null

  const name =
    type === 'master' ? input.masterName :
    type === 'worker' ? input.workerName :
    type === 'foreman' ? input.foremanName :
    type === 'subcontractor' ? input.subcontractorName :
    input.officeName

  return name || CONTRACTOR_FALLBACK[type]
}

/** Сортировка операций по дате: новые сверху, операции без даты — в конец */
export function sortOperationsByDateDesc<T extends { operationDate: unknown }>(rows: T[]): T[] {
  const time = (d: unknown) => {
    if (!d) return 0
    const t = new Date(d as any).getTime()
    return Number.isFinite(t) ? t : 0
  }
  return [...rows].sort((a, b) => time(b.operationDate) - time(a.operationDate))
}
