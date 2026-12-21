// server/utils/financeGuard.ts
/**
 * 💰 Санитайзер ответов для «смешанных» эндпоинтов.
 *
 * Зачем: часть эндпоинтов отдаёт вместе с нефинансовыми данными денежные
 * поля (объект «несёт» в себе totalIncome/totalWorks/profit/totalBalance,
 * список материалов — amount, работы — workerAmount, контрагенты — balance).
 * Таким эндпоинтам нельзя ставить 403 (страница без денег должна работать),
 * поэтому ответ ПРОЕКТИРУЕТСЯ под пользователя:
 *
 * - финансовая роль (`FINANCE_ROLES`) → ответ не меняется;
 * - остальные → финансовые поля УДАЛЯЮТСЯ (не обнуляются: ноль — тоже
 *   утечка) и добавляется флаг `financeHidden: true` для клиента.
 *
 * ⚠️ Правило: любой новый эндпоинт, возвращающий строки `objects`,
 * `materials`, `works`, `contractors`, обязан прогнать ответ через эти
 * функции. Чисто финансовые эндпоинты вместо этого закрываются
 * `financeGuard()` в server/middleware/auth.ts (403).
 *
 * Использование:
 *   import { guardObjectList } from '../../utils/financeGuard'
 *   return guardObjectList(event, enhancedObjects)
 */
import type { H3Event } from 'h3'
import {
  FINANCE_HIDDEN_FLAG,
  OBJECT_FINANCE_FIELDS,
  MATERIAL_FINANCE_FIELDS,
  WORK_FINANCE_FIELDS,
  CONTRACTOR_FINANCE_FIELDS
} from 'shared/constants/finance'
import { eventCanSeeAllFinances } from './financeAccess'

type AnyRecord = Record<string, any>

// ============================================
// ПРИМИТИВЫ
// ============================================

/** Копия объекта без указанных ключей (вход не мутируем). */
function omitKeys<T extends AnyRecord>(source: T, keys: readonly string[]): AnyRecord {
  const clone: AnyRecord = { ...source }
  for (const key of keys) delete clone[key]
  return clone
}

/**
 * Строка объекта без финансовых полей и без денежных колонок `objects`.
 * Возвращает копию с флагом `financeHidden`.
 */
export function stripObjectItem<T extends AnyRecord>(item: T): AnyRecord {
  const clone = omitKeys(item, OBJECT_FINANCE_FIELDS)
  // `finance` в списке объектов организации (getObjectGroupContext)
  delete clone.finance
  clone[FINANCE_HIDDEN_FLAG] = true
  return clone
}

/** Материал без суммы. */
export function stripMaterialItem<T extends AnyRecord>(item: T): AnyRecord {
  return omitKeys(item, MATERIAL_FINANCE_FIELDS)
}

/** Работа без суммы. */
export function stripWorkItem<T extends AnyRecord>(item: T): AnyRecord {
  return omitKeys(item, WORK_FINANCE_FIELDS)
}

/** Контрагент без баланса и подневной ставки. */
export function stripContractorItem<T extends AnyRecord>(item: T): AnyRecord {
  return omitKeys(item, CONTRACTOR_FINANCE_FIELDS)
}

// ============================================
// ОБЪЕКТЫ
// ============================================

/**
 * Список объектов (`GET /api/objects`): строки с финансами, сметой,
 * статистикой счетов/актов. Без финансовой роли всё это вырезается.
 */
export function guardObjectList<T extends AnyRecord>(event: H3Event, rows: T[]): Array<T | AnyRecord> {
  if (eventCanSeeAllFinances(event)) return rows
  return (rows || []).map(row => stripObjectItem(row))
}

/**
 * Один объект (`GET/PUT/POST /api/objects...`): убирает денежные колонки
 * `objects` (totalIncome/totalWorks/profit/totalBalance).
 */
export function guardObjectRow<T extends AnyRecord | null | undefined>(
  event: H3Event,
  row: T
): T | AnyRecord | null {
  if (!row) return row ?? null
  if (eventCanSeeAllFinances(event)) return row
  return stripObjectItem(row)
}

/**
 * Карточка объекта (`GET /api/objects/[id]/full`), включая сводный режим
 * организации (`?view=all`): убирает finances/бюджет/счета/акты/договор,
 * суммы материалов, итоги по организации. `groupObjects` сохраняются
 * (нужны для вкладок объектов), но без финансов.
 */
export function guardObjectFullPayload<T extends AnyRecord>(event: H3Event, payload: T): T | AnyRecord {
  if (eventCanSeeAllFinances(event)) return payload

  const source: AnyRecord = payload || {}
  const groupObjects = Array.isArray(source.groupObjects)
    ? source.groupObjects.map((item: AnyRecord) => stripObjectItem(item))
    : undefined

  const result: AnyRecord = omitKeys(source, OBJECT_FINANCE_FIELDS)

  if (groupObjects) result.groupObjects = groupObjects
  if (Array.isArray(result.materials)) {
    result.materials = result.materials.map((m: AnyRecord) => stripMaterialItem(m))
  }

  result[FINANCE_HIDDEN_FLAG] = true
  return result
}

/**
 * Контекст организации (`GET /api/objects/[id]/group`,
 * `GET /api/object-groups/[id]`): `{ group, objects, totals }`.
 * Объекты остаются (вкладки, карточка организации), финансы и итоги — нет.
 */
export function guardGroupContext<T extends AnyRecord>(event: H3Event, payload: T): T | AnyRecord {
  if (eventCanSeeAllFinances(event)) return payload

  const source: AnyRecord = payload || {}
  const objects = Array.isArray(source.objects)
    ? source.objects.map((item: AnyRecord) => stripObjectItem(item))
    : []

  const result: AnyRecord = omitKeys(source, OBJECT_FINANCE_FIELDS)
  result.objects = objects
  result.totals = null
  result[FINANCE_HIDDEN_FLAG] = true
  return result
}

// ============================================
// МАТЕРИАЛЫ / РАБОТЫ / КОНТРАГЕНТЫ
// ============================================

export function guardMaterialList<T extends AnyRecord>(event: H3Event, rows: T[]): Array<T | AnyRecord> {
  if (eventCanSeeAllFinances(event)) return rows
  return (rows || []).map(row => stripMaterialItem(row))
}

export function guardMaterialRow<T extends AnyRecord | null | undefined>(event: H3Event, row: T) {
  if (!row) return row ?? null
  if (eventCanSeeAllFinances(event)) return row
  return stripMaterialItem(row)
}

export function guardWorkList<T extends AnyRecord>(event: H3Event, rows: T[]): Array<T | AnyRecord> {
  if (eventCanSeeAllFinances(event)) return rows
  return (rows || []).map(row => stripWorkItem(row))
}

export function guardWorkRow<T extends AnyRecord | null | undefined>(event: H3Event, row: T) {
  if (!row) return row ?? null
  if (eventCanSeeAllFinances(event)) return row
  return stripWorkItem(row)
}

export function guardContractorList<T extends AnyRecord>(event: H3Event, rows: T[]): Array<T | AnyRecord> {
  if (eventCanSeeAllFinances(event)) return rows
  return (rows || []).map(row => stripContractorItem(row))
}

export function guardContractorRow<T extends AnyRecord | null | undefined>(event: H3Event, row: T) {
  if (!row) return row ?? null
  if (eventCanSeeAllFinances(event)) return row
  return stripContractorItem(row)
}
