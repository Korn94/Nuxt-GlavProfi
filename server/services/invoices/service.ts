// server/services/invoices/service.ts
/**
 * 🧾 Сервис модуля «Счета на оплату».
 *
 * Бизнес-логика:
 * - нумерация ДДММГГ/N (16.12.2026 → 161226/1, второй за день → 161226/2);
 * - снимок реквизитов поставщика/банка из shared/constants/sellers.ts;
 * - расчёт сумм на сервере (цены без НДС, НДС сверху);
 * - синхронизация с чек-листом объекта (object_invoices.invoiceId);
 * - статусы: draft → issued → sent → paid / cancelled.
 */
import { createError } from 'h3'
import { and, count, desc, eq, gte, like, lte, or, type SQL } from 'drizzle-orm'
import { db } from '../../db'
import { invoices, invoiceItems, objectInvoices, objects } from '../../db/schema'
import type {
  InvoiceDTO,
  InvoiceInput,
  InvoiceItemDTO,
  InvoiceListItemDTO,
  InvoicePurposeKind,
  InvoiceStatus,
} from 'shared/types/invoices'
import { isValidInvoiceStatus, isValidPurposeKind } from 'shared/types/invoices'
import {
  DEFAULT_BANK_KEY,
  DEFAULT_SELLER_KEY,
  getSellerBank,
  getSellerProfile,
} from 'shared/constants/sellers'
import { invoiceNumberPrefix, todayIsoDate } from 'shared/utils/invoiceFormat'

type InvoiceRow = typeof invoices.$inferSelect
type InvoiceItemRow = typeof invoiceItems.$inferSelect

// ============================================
// 🧰 ХЕЛПЕРЫ
// ============================================

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** Дата → 'YYYY-MM-DD' (локальные компоненты, без TZ-сдвигов) */
function ymdFromDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Приводит дату (строка/Date) к 'YYYY-MM-DD' или возвращает fallback */
function normalizeYmd(value: unknown, fallback: string | null = null): string | null {
  if (value === null || value === undefined || value === '') return fallback
  if (value instanceof Date) return ymdFromDate(value)
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) return `${match[1]}-${match[2]}-${match[3]}`
  return fallback
}

/** Datetime-значение из БД (Date или строка) → строка */
function toIsoTimestamp(value: unknown): string | null {
  if (!value) return null
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

/** Текущее время сервера (локальное) в формате MySQL DATETIME */
function nowDateTime(): string {
  const now = new Date()
  return `${ymdFromDate(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`
}

/**
 * Текущее время в UTC в формате MySQL DATETIME.
 * Нужно только для таблицы `object_invoices`: все существующие её писатели
 * (server/api/objects/...) хранят `statusDate` в UTC — не смешиваем конвенции.
 */
function nowDateTimeUtc(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ')
}

function cleanText(value: unknown, maxLength = 1000): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  return text.slice(0, maxLength)
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function parseDecimalInput(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback
  const num = Number(String(value).replace(',', '.'))
  return Number.isFinite(num) ? num : fallback
}

/** Ставка НДС: 0..100, по умолчанию 20 */
function normalizeVatRate(value: unknown, fallback = 20): number {
  const num = parseDecimalInput(value, fallback)
  if (!Number.isFinite(num) || num < 0 || num > 100) return fallback
  return roundMoney(num)
}

// ============================================
// 📦 ПОЗИЦИИ И ИТОГИ
// ============================================

interface NormalizedItem {
  order: number
  name: string
  unit: string | null
  quantity: string
  unitPrice: string
  amount: string
  isHeading: boolean
}

/**
 * Нормализация позиций из запроса.
 * - Полностью пустые строки (без наименования и без цены) молча пропускаются.
 * - Строка с ценой, но без наименования — ошибка 400, чтобы строка не «исчезла»
 *   при сохранении без объяснения пользователю.
 * - Количество: пусто/не число → 1, отрицательное → 0 (0 допустим).
 * - Заголовок раздела (`isHeading`): берётся только наименование, количество и
 *   цены обнуляются; пустой заголовок молча пропускается (без ошибки 400).
 */
export function normalizeItemInputs(raw: InvoiceInput['items']): NormalizedItem[] {
  if (!Array.isArray(raw)) return []
  const result: NormalizedItem[] = []

  for (let index = 0; index < raw.length; index++) {
    const item = raw[index]
    if (!item || typeof item !== 'object') continue

    const name = String(item.name ?? '').trim().slice(0, 1000)
    const isHeading = Boolean(item.isHeading)

    if (isHeading) {
      // Заголовок — только подпись: единицу, количество и цену игнорируем
      if (!name) continue
      result.push({
        order: result.length,
        name,
        unit: null,
        quantity: '0.000',
        unitPrice: '0.00',
        amount: '0.00',
        isHeading: true,
      })
      continue
    }

    const priceRaw = parseDecimalInput(item.unitPrice, 0)
    const unitPrice = priceRaw > 0 ? priceRaw : 0

    if (!name) {
      if (unitPrice > 0) {
        throw createError({
          statusCode: 400,
          message: `Позиция № ${index + 1}: укажите наименование (цена уже заполнена)`,
        })
      }
      continue
    }

    const quantityRaw = parseDecimalInput(item.quantity, NaN)
    const quantity = Number.isFinite(quantityRaw) ? Math.max(0, quantityRaw) : 1
    const amount = roundMoney(quantity * unitPrice)

    result.push({
      order: result.length,
      name,
      unit: cleanText(item.unit, 50),
      quantity: quantity.toFixed(3),
      unitPrice: unitPrice.toFixed(2),
      amount: amount.toFixed(2),
      isHeading: false,
    })
  }

  return result
}

interface InvoiceTotals {
  subtotal: string
  vatAmount: string
  total: string
}

/** Итоги: цены без НДС, НДС начисляется сверху */
export function calculateInvoiceTotals(
  items: Array<{ amount: string | number }>,
  vatEnabled: boolean,
  vatRate: number
): InvoiceTotals {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  )
  const vatAmount = vatEnabled ? roundMoney(subtotal * (vatRate / 100)) : 0
  const total = roundMoney(subtotal + vatAmount)

  return {
    subtotal: subtotal.toFixed(2),
    vatAmount: vatAmount.toFixed(2),
    total: total.toFixed(2),
  }
}

// ============================================
// 🔢 НУМЕРАЦИЯ ДДММГГ/N
// ============================================

/** Следующий номер для даты счёта: 16.12.2026 → 161226/1, 161226/2, … */
export async function generateNextInvoiceNumber(invoiceDate?: string | null): Promise<string> {
  const date = normalizeYmd(invoiceDate) || todayIsoDate()
  const prefix = invoiceNumberPrefix(date)
  if (!prefix) {
    return `${Date.now()}`
  }

  const rows = await db
    .select({ number: invoices.number })
    .from(invoices)
    .where(like(invoices.number, `${prefix}%`))

  const pattern = new RegExp(`^${prefix}[/-](\\d+)$`)
  let max = 0
  for (const row of rows) {
    const match = String(row.number).match(pattern)
    if (match?.[1]) {
      max = Math.max(max, Number(match[1]) || 0)
    }
  }

  return `${prefix}/${max + 1}`
}

async function assertNumberFree(number: string, exceptId?: number): Promise<void> {
  const [existing] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(eq(invoices.number, number))
    .limit(1)

  if (existing && Number(existing.id) !== exceptId) {
    throw createError({
      statusCode: 409,
      message: `Счёт с номером ${number} уже существует`,
    })
  }
}

/** Ошибка уникальности номера (MySQL ER_DUP_ENTRY) */
function isDuplicateNumberError(error: any): boolean {
  return error?.code === 'ER_DUP_ENTRY' || String(error?.message || '').includes('Duplicate entry')
}

// ============================================
// 🏢 СНИМОК ПОСТАВЩИКА И БАНКА
// ============================================

interface SellerSnapshotFields {
  sellerKey: string
  sellerName: string
  sellerFullName: string
  sellerInn: string
  sellerKpp: string | null
  sellerOgrn: string | null
  sellerOgrnLabel: 'ОГРН' | 'ОГРНИП'
  sellerAddress: string
  sellerSignaturePost: string
  sellerSignatory: string
  bankKey: string
  bankName: string
  bankBik: string
  bankAccount: string
  bankCorrAccount: string
}

function resolveSellerSnapshot(
  sellerKeyInput: string | null | undefined,
  bankKeyInput: string | null | undefined,
  bankAccountOverride?: string | null
): SellerSnapshotFields {
  const seller =
    getSellerProfile(sellerKeyInput) ?? getSellerProfile(DEFAULT_SELLER_KEY)
  if (!seller) {
    throw createError({ statusCode: 500, message: 'Справочник поставщиков не настроен' })
  }

  const bank =
    getSellerBank(seller.key, bankKeyInput ?? DEFAULT_BANK_KEY) ?? seller.banks[0]

  const overrideAccount = cleanText(bankAccountOverride, 20)
  const account = overrideAccount || bank?.account || ''

  return {
    sellerKey: seller.key,
    sellerName: seller.shortName,
    sellerFullName: seller.fullName,
    sellerInn: seller.inn,
    sellerKpp: seller.kpp,
    sellerOgrn: seller.ogrn,
    sellerOgrnLabel: seller.ogrnLabel,
    sellerAddress: seller.address,
    sellerSignaturePost: seller.signaturePost,
    sellerSignatory: seller.signatureName,
    bankKey: bank?.key || '',
    bankName: bank?.bankName || '',
    bankBik: bank?.bik || '',
    bankAccount: account,
    bankCorrAccount: bank?.corrAccount || '',
  }
}

// ============================================
// 🔄 СИНХРОНИЗАЦИЯ С ОБЪЕКТОМ (object_invoices)
// ============================================

const PURPOSE_TO_SUBTYPE: Record<InvoicePurposeKind, 'advance' | 'intermediate' | 'final' | 'additional' | null> = {
  advance: 'advance',
  intermediate: 'intermediate',
  final: 'final',
  other: null,
}

/** Статус счёта → статус строки object_invoices. null — не синхронизируем (отменён). */
const INVOICE_TO_OBJECT_STATUS: Record<InvoiceStatus, 'prepared' | 'sent' | 'paid' | null> = {
  draft: 'prepared',
  issued: 'sent',
  sent: 'sent',
  paid: 'paid',
  cancelled: null,
}

/**
 * Актуализирует строку чек-листа объекта, привязанную к счёту.
 * - Синхронизация выключена / объект не выбран — сгенерированная строка удаляется.
 * - Счёт отменён — строку НЕ удаляем (сохраняем историю), просто не обновляем;
 *   если счёт вернут в работу, синхронизация продолжится.
 */
async function syncObjectInvoice(invoiceId: number, row: InvoiceRow): Promise<void> {
  const [existing] = await db
    .select()
    .from(objectInvoices)
    .where(eq(objectInvoices.invoiceId, invoiceId))
    .limit(1)

  const linked = Boolean(row.objectId) && Boolean(row.syncWithObject)

  if (!linked) {
    if (existing) {
      await db.delete(objectInvoices).where(eq(objectInvoices.id, existing.id))
    }
    return
  }

  const status = INVOICE_TO_OBJECT_STATUS[row.status as InvoiceStatus] ?? null

  // Отменённый счёт — строку чек-листа оставляем как есть (история не теряется)
  if (!status) return

  const purposeKind = isValidPurposeKind(row.purposeKind) ? row.purposeKind : 'other'
  const payload = {
    objectId: Number(row.objectId),
    name: `Счёт № ${row.number}`.slice(0, 255),
    amount: String(row.total),
    comment: row.paymentPurpose ? String(row.paymentPurpose) : null,
    subtype: PURPOSE_TO_SUBTYPE[purposeKind],
    status: status as 'prepared' | 'sent' | 'paid',
    invoiceId,
  }

  if (existing) {
    const updates: Record<string, any> = { ...payload, updatedAt: new Date() }
    if (existing.status !== status) {
      updates.statusDate = nowDateTimeUtc()
    }
    await db.update(objectInvoices).set(updates).where(eq(objectInvoices.id, existing.id))
  } else {
    await db.insert(objectInvoices).values({
      ...payload,
      statusDate: nowDateTimeUtc(),
    })
  }
}

/**
 * Проверка существования объекта перед привязкой счёта.
 * Иначе при ссылке на несуществующий объект падает FK-ошибка (500).
 */
async function assertObjectExists(objectId: number): Promise<void> {
  const [exists] = await db
    .select({ id: objects.id })
    .from(objects)
    .where(eq(objects.id, objectId))
    .limit(1)
  if (!exists) {
    throw createError({ statusCode: 400, message: 'Объект не найден' })
  }
}

// ============================================
// 🗺️ MAPPING → DTO
// ============================================

function mapItemRow(row: InvoiceItemRow): InvoiceItemDTO {
  return {
    id: Number(row.id),
    order: Number(row.order) || 0,
    name: row.name,
    unit: row.unit || '',
    quantity: Number(row.quantity) || 0,
    unitPrice: Number(row.unitPrice) || 0,
    amount: Number(row.amount) || 0,
    isHeading: Boolean(row.isHeading),
  }
}

function mapInvoiceRow(
  row: InvoiceRow,
  items: InvoiceItemRow[],
  objectInvoiceId: number | null = null
): InvoiceDTO {
  return {
    id: Number(row.id),
    number: row.number,
    invoiceDate: normalizeYmd(row.invoiceDate) || todayIsoDate(),
    status: (isValidInvoiceStatus(row.status) ? row.status : 'draft') as InvoiceStatus,
    statusDate: toIsoTimestamp(row.statusDate),
    paidAt: toIsoTimestamp(row.paidAt),

    sellerKey: row.sellerKey,
    sellerName: row.sellerName,
    sellerFullName: row.sellerFullName || '',
    sellerInn: row.sellerInn || '',
    sellerKpp: row.sellerKpp || null,
    sellerOgrn: row.sellerOgrn || null,
    sellerOgrnLabel: row.sellerOgrnLabel === 'ОГРН' ? 'ОГРН' : 'ОГРНИП',
    sellerAddress: row.sellerAddress || '',
    sellerSignaturePost: row.sellerSignaturePost || '',
    sellerSignatory: row.sellerSignatory || '',

    bankKey: row.bankKey || '',
    bankName: row.bankName || '',
    bankBik: row.bankBik || '',
    bankAccount: row.bankAccount || '',
    bankCorrAccount: row.bankCorrAccount || '',
    showCorrAccount: Boolean(row.showCorrAccount),

    buyerName: row.buyerName,
    buyerFullName: row.buyerFullName || null,
    buyerInn: row.buyerInn || null,
    buyerKpp: row.buyerKpp || null,
    buyerOgrn: row.buyerOgrn || null,
    buyerType: row.buyerType || null,
    buyerAddress: row.buyerAddress || null,
    buyerStatus: row.buyerStatus || null,

    subtotal: Number(row.subtotal) || 0,
    vatEnabled: Boolean(row.vatEnabled),
    vatRate: Number(row.vatRate) || 0,
    vatAmount: Number(row.vatAmount) || 0,
    total: Number(row.total) || 0,

    purposeKind: (isValidPurposeKind(row.purposeKind) ? row.purposeKind : 'other') as InvoicePurposeKind,
    paymentPurpose: row.paymentPurpose || null,
    contractNumber: row.contractNumber || null,
    contractDate: normalizeYmd(row.contractDate),
    comment: row.comment || null,

    objectId: row.objectId != null ? Number(row.objectId) : null,
    objectInvoiceId,
    syncWithObject: Boolean(row.syncWithObject),

    createdBy: row.createdBy != null ? Number(row.createdBy) : null,
    createdAt: toIsoTimestamp(row.createdAt) || new Date().toISOString(),
    updatedAt: toIsoTimestamp(row.updatedAt) || new Date().toISOString(),
    items: items.map(mapItemRow),
  }
}

function mapInvoiceListItem(row: InvoiceRow): InvoiceListItemDTO {
  return {
    id: Number(row.id),
    number: row.number,
    invoiceDate: normalizeYmd(row.invoiceDate) || todayIsoDate(),
    status: (isValidInvoiceStatus(row.status) ? row.status : 'draft') as InvoiceStatus,
    buyerName: row.buyerName,
    buyerInn: row.buyerInn || null,
    sellerKey: row.sellerKey,
    total: Number(row.total) || 0,
    objectId: row.objectId != null ? Number(row.objectId) : null,
    syncWithObject: Boolean(row.syncWithObject),
    paidAt: toIsoTimestamp(row.paidAt),
    createdAt: toIsoTimestamp(row.createdAt) || new Date().toISOString(),
  }
}

// ============================================
// 📄 ПАГИНАЦИЯ СПИСКА
// ============================================

/** Размер страницы списка счетов по умолчанию и максимум */
const DEFAULT_LIST_LIMIT = 50
const MAX_LIST_LIMIT = 200

function normalizeListLimit(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_LIST_LIMIT
  return Math.min(Math.floor(num), MAX_LIST_LIMIT)
}

function normalizeListOffset(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return 0
  return Math.floor(num)
}

// ============================================
// 🧾 СЕРВИС
// ============================================

export class InvoiceService {
  /**
   * Список счетов (свежие сверху) с фильтрами по статусу/году/поиску.
   * Постранично: limit (по умолчанию 50, максимум 200) + offset.
   */
  static async list(params: {
    status?: string | null
    year?: string | null
    q?: string | null
    limit?: number | string | null
    offset?: number | string | null
  }): Promise<{ items: InvoiceListItemDTO[]; total: number }> {
    const conditions: SQL[] = []

    if (params.status && isValidInvoiceStatus(params.status)) {
      conditions.push(eq(invoices.status, params.status))
    }

    if (params.year) {
      const year = Number(params.year)
      if (Number.isInteger(year) && year >= 2000 && year <= 2100) {
        conditions.push(gte(invoices.invoiceDate, `${year}-01-01`))
        conditions.push(lte(invoices.invoiceDate, `${year}-12-31 23:59:59`))
      }
    }

    const q = String(params.q || '').trim()
    if (q) {
      const searchCondition = or(
        like(invoices.number, `%${q}%`),
        like(invoices.buyerName, `%${q}%`),
        like(invoices.buyerInn, `%${q}%`)
      )
      if (searchCondition) conditions.push(searchCondition)
    }

    const where = conditions.length ? and(...conditions) : undefined
    const limit = normalizeListLimit(params.limit)
    const offset = normalizeListOffset(params.offset)

    const [countRow] = await db
      .select({ value: count() })
      .from(invoices)
      .where(where)

    const rows = await db
      .select()
      .from(invoices)
      .where(where)
      .orderBy(desc(invoices.invoiceDate), desc(invoices.id))
      .limit(limit)
      .offset(offset)

    return {
      items: rows.map(mapInvoiceListItem),
      total: Number(countRow?.value) || 0,
    }
  }

  /** Полный счёт с позициями */
  static async getById(id: number): Promise<InvoiceDTO | null> {
    const [row] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1)
    if (!row) return null

    const items = await db
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, id))
      .orderBy(invoiceItems.order, invoiceItems.id)

    const [syncRow] = await db
      .select({ id: objectInvoices.id })
      .from(objectInvoices)
      .where(eq(objectInvoices.invoiceId, id))
      .limit(1)

    return mapInvoiceRow(row, items, syncRow ? Number(syncRow.id) : null)
  }

  /** Создание счёта (номер генерируется, если не передан) */
  static async create(input: InvoiceInput, userId?: number | null): Promise<InvoiceDTO> {
    const buyerName = String(input.buyerName ?? '').trim().slice(0, 500)
    if (!buyerName) {
      throw createError({ statusCode: 400, message: 'Укажите покупателя (наименование)' })
    }

    const invoiceDate = normalizeYmd(input.invoiceDate) || todayIsoDate()
    const sellerSnapshot = resolveSellerSnapshot(input.sellerKey, input.bankKey, input.bankAccount)
    const items = normalizeItemInputs(input.items)

    const vatEnabled = Boolean(input.vatEnabled)
    const vatRate = normalizeVatRate(input.vatRate, 20)
    const totals = calculateInvoiceTotals(items, vatEnabled, vatRate)

    const status: InvoiceStatus =
      input.status && isValidInvoiceStatus(input.status) && ['draft', 'issued'].includes(input.status)
        ? input.status
        : 'draft'

    const purposeKind: InvoicePurposeKind = isValidPurposeKind(input.purposeKind)
      ? input.purposeKind
      : 'other'

    const objectId = input.objectId != null && Number(input.objectId) > 0
      ? Number(input.objectId)
      : null
    if (objectId != null) await assertObjectExists(objectId)

    const now = nowDateTime()

    // Поля без номера — номер подставляется при вставке (вручную или автоматически)
    const baseValues = {
      invoiceDate,
      status,
      statusDate: now,
      paidAt: null,
      ...sellerSnapshot,
      // Показывать корр. счёт в бланке — по умолчанию нет (нужен редко)
      showCorrAccount: Boolean(input.showCorrAccount),
      buyerName,
      buyerFullName: cleanText(input.buyerFullName, 1000),
      buyerInn: cleanText(input.buyerInn, 12),
      buyerKpp: cleanText(input.buyerKpp, 9),
      buyerOgrn: cleanText(input.buyerOgrn, 15),
      buyerType: cleanText(input.buyerType, 20),
      buyerAddress: cleanText(input.buyerAddress, 1000),
      buyerStatus: cleanText(input.buyerStatus, 30),
      subtotal: totals.subtotal,
      vatEnabled,
      vatRate: vatRate.toFixed(2),
      vatAmount: totals.vatAmount,
      total: totals.total,
      purposeKind,
      paymentPurpose: cleanText(input.paymentPurpose, 2000),
      contractNumber: cleanText(input.contractNumber, 100),
      contractDate: normalizeYmd(input.contractDate),
      comment: cleanText(input.comment, 2000),
      objectId,
      syncWithObject: Boolean(input.syncWithObject),
      createdBy: userId ?? null,
      createdAt: now,
      updatedAt: now,
    }

    /** Вставка счёта с номером + чтение созданной строки */
    const insertInvoice = async (number: string): Promise<InvoiceRow> => {
      try {
        await db.insert(invoices).values({ ...baseValues, number } as any)
      } catch (error: any) {
        if (isDuplicateNumberError(error)) {
          throw createError({ statusCode: 409, message: `Счёт с номером ${number} уже существует` })
        }
        throw error
      }

      const [created] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.number, number))
        .limit(1)
      if (!created) {
        throw createError({ statusCode: 500, message: 'Не удалось создать счёт' })
      }
      return created
    }

    const numberInput = String(input.number ?? '').trim()
    let created: InvoiceRow

    if (numberInput) {
      // Номер задан вручную — проверяем занятость и вставляем
      await assertNumberFree(numberInput)
      created = await insertInvoice(numberInput)
    } else {
      created = await this.insertWithAutoNumber(insertInvoice, invoiceDate)
    }

    const invoiceId = Number(created.id)

    if (items.length) {
      await db.insert(invoiceItems).values(items.map(item => ({ ...item, invoiceId })))
    }

    await syncObjectInvoice(invoiceId, created)

    const dto = await this.getById(invoiceId)
    if (!dto) throw createError({ statusCode: 500, message: 'Не удалось получить созданный счёт' })
    return dto
  }

  /**
   * Подбор свободного авто-номера и вставка счёта.
   * При гонке (два параллельных создания) номер может успеть занять другой запрос —
   * тогда номер пересчитывается и попытка повторяется (до 3 раз).
   */
  private static async insertWithAutoNumber(
    insertInvoice: (number: string) => Promise<InvoiceRow>,
    invoiceDate: string
  ): Promise<InvoiceRow> {
    let lastError: any = null
    for (let attempt = 0; attempt < 3; attempt++) {
      const nextNumber = await generateNextInvoiceNumber(invoiceDate)
      try {
        return await insertInvoice(nextNumber)
      } catch (error: any) {
        if (error?.statusCode !== 409) throw error
        lastError = error
      }
    }
    throw lastError ?? createError({ statusCode: 500, message: 'Не удалось подобрать номер счёта' })
  }

  /** Следующий номер для формы (без создания счёта) */
  static async nextNumber(invoiceDate?: string | null): Promise<string> {
    return generateNextInvoiceNumber(invoiceDate)
  }

  /** Обновление счёта (частичное: меняются только переданные поля) */
  static async update(id: number, input: InvoiceInput): Promise<InvoiceDTO> {
    const [existing] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1)
    if (!existing) {
      throw createError({ statusCode: 404, message: 'Счёт не найден' })
    }

    const updates: Record<string, any> = {}

    // ── Позиции ────────────────────────────────────────────────
    const currentItemRows = await db
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, id))
      .orderBy(invoiceItems.order, invoiceItems.id)

    let itemsForTotals: Array<{ amount: string | number }> = currentItemRows.map(row => ({
      amount: String(row.amount),
    }))
    let normalizedItems: NormalizedItem[] | null = null

    if (input.items !== undefined) {
      normalizedItems = normalizeItemInputs(input.items)
      itemsForTotals = normalizedItems
    }

    // ── Номер и дата ───────────────────────────────────────────
    if (input.number !== undefined) {
      const number = String(input.number ?? '').trim()
      if (!number) {
        throw createError({ statusCode: 400, message: 'Номер счёта не может быть пустым' })
      }
      if (number !== existing.number) {
        await assertNumberFree(number, id)
        updates.number = number
      }
    }

    if (input.invoiceDate !== undefined) {
      updates.invoiceDate = normalizeYmd(input.invoiceDate) || todayIsoDate()
    }

    // ── Поставщик и банк ───────────────────────────────────────
    // Снимок реквизитов пересобираем из справочника ТОЛЬКО при смене поставщика
    // или банка. Иначе старый счёт сохраняет свои реквизиты: правка справочника
    // не переписывает уже выставленные счета.
    const sellerChanged = input.sellerKey !== undefined && input.sellerKey !== existing.sellerKey
    const bankChanged = input.bankKey !== undefined && input.bankKey !== existing.bankKey

    if (sellerChanged || bankChanged) {
      const effectiveSellerKey = input.sellerKey !== undefined ? input.sellerKey : existing.sellerKey
      const effectiveBankKey = input.bankKey !== undefined ? input.bankKey : existing.bankKey
      const bankAccountOverride = input.bankAccount !== undefined ? input.bankAccount : null
      Object.assign(
        updates,
        resolveSellerSnapshot(effectiveSellerKey, effectiveBankKey, bankAccountOverride)
      )
    } else if (input.bankAccount !== undefined) {
      // Меняется только расчётный счёт (например, вписали вручную для «Точки»)
      const bankAccount = cleanText(input.bankAccount, 20) || ''
      if (bankAccount !== (existing.bankAccount || '')) {
        updates.bankAccount = bankAccount
      }
    }

    // Показывать корр. счёт в печатной форме (галочка в редакторе, нужна редко)
    if (input.showCorrAccount !== undefined) {
      updates.showCorrAccount = Boolean(input.showCorrAccount)
    }

    // ── Покупатель ─────────────────────────────────────────────
    if (input.buyerName !== undefined) {
      const buyerName = String(input.buyerName ?? '').trim().slice(0, 500)
      if (!buyerName) {
        throw createError({ statusCode: 400, message: 'Укажите покупателя (наименование)' })
      }
      updates.buyerName = buyerName
    }
    if (input.buyerFullName !== undefined) updates.buyerFullName = cleanText(input.buyerFullName, 1000)
    if (input.buyerInn !== undefined) updates.buyerInn = cleanText(input.buyerInn, 12)
    if (input.buyerKpp !== undefined) updates.buyerKpp = cleanText(input.buyerKpp, 9)
    if (input.buyerOgrn !== undefined) updates.buyerOgrn = cleanText(input.buyerOgrn, 15)
    if (input.buyerType !== undefined) updates.buyerType = cleanText(input.buyerType, 20)
    if (input.buyerAddress !== undefined) updates.buyerAddress = cleanText(input.buyerAddress, 1000)
    if (input.buyerStatus !== undefined) updates.buyerStatus = cleanText(input.buyerStatus, 30)

    return this.finishUpdate(id, existing, updates, itemsForTotals, normalizedItems, input)
  }

  /** Вторая часть update: итоги, назначение, статус, позиции, сохранение, синхронизация */
  private static async finishUpdate(
    id: number,
    existing: InvoiceRow,
    updates: Record<string, any>,
    itemsForTotals: Array<{ amount: string | number }>,
    normalizedItems: NormalizedItem[] | null,
    input: InvoiceInput
  ): Promise<InvoiceDTO> {
    // ── НДС и суммы ────────────────────────────────────────────
    const vatEnabled = input.vatEnabled !== undefined
      ? Boolean(input.vatEnabled)
      : Boolean(existing.vatEnabled)
    const vatRate = input.vatRate !== undefined
      ? normalizeVatRate(input.vatRate, Number(existing.vatRate) || 20)
      : (Number(existing.vatRate) || 0)
    const totals = calculateInvoiceTotals(itemsForTotals, vatEnabled, vatRate)

    Object.assign(updates, {
      subtotal: totals.subtotal,
      vatEnabled,
      vatRate: vatRate.toFixed(2),
      vatAmount: totals.vatAmount,
      total: totals.total,
    })

    // ── Назначение платежа ─────────────────────────────────────
    if (input.purposeKind !== undefined) {
      updates.purposeKind = isValidPurposeKind(input.purposeKind)
        ? input.purposeKind
        : existing.purposeKind
    }
    if (input.paymentPurpose !== undefined) updates.paymentPurpose = cleanText(input.paymentPurpose, 2000)
    if (input.contractNumber !== undefined) updates.contractNumber = cleanText(input.contractNumber, 100)
    if (input.contractDate !== undefined) updates.contractDate = normalizeYmd(input.contractDate)
    if (input.comment !== undefined) updates.comment = cleanText(input.comment, 2000)

    // ── Связь с объектом ───────────────────────────────────────
    if (input.objectId !== undefined) {
      const nextObjectId = input.objectId != null && Number(input.objectId) > 0
        ? Number(input.objectId)
        : null
      if (nextObjectId != null) await assertObjectExists(nextObjectId)
      updates.objectId = nextObjectId
    }
    if (input.syncWithObject !== undefined) {
      updates.syncWithObject = Boolean(input.syncWithObject)
    }

    // ── Статус (через обновление) ──────────────────────────────
    if (input.status !== undefined && input.status !== existing.status) {
      if (!isValidInvoiceStatus(input.status)) {
        throw createError({ statusCode: 400, message: 'Недопустимый статус счёта' })
      }
      updates.status = input.status
      updates.statusDate = nowDateTime()
      updates.paidAt = input.status === 'paid' ? nowDateTime() : null
    }

    // ── Позиции: замена ────────────────────────────────────────
    if (normalizedItems) {
      await db.delete(invoiceItems).where(eq(invoiceItems.invoiceId, id))
      if (normalizedItems.length) {
        await db.insert(invoiceItems).values(normalizedItems.map(item => ({ ...item, invoiceId: id })))
      }
    }

    updates.updatedAt = nowDateTime()
    await db.update(invoices).set(updates).where(eq(invoices.id, id))

    const [row] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1)
    if (!row) throw createError({ statusCode: 404, message: 'Счёт не найден' })

    await syncObjectInvoice(id, row)

    const dto = await this.getById(id)
    if (!dto) throw createError({ statusCode: 404, message: 'Счёт не найден' })
    return dto
  }

  /**
   * Удаление счёта (вместе с позициями).
   * Строка чек-листа объекта НЕ удаляется: FK `object_invoices.invoice_id`
   * (ON DELETE SET NULL) отвязывает её от счёта — запись остаётся в объекте
   * как ручная (история не теряется).
   */
  static async delete(id: number): Promise<void> {
    const [existing] = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(eq(invoices.id, id))
      .limit(1)
    if (!existing) {
      throw createError({ statusCode: 404, message: 'Счёт не найден' })
    }

    await db.delete(invoiceItems).where(eq(invoiceItems.invoiceId, id))
    await db.delete(invoices).where(eq(invoices.id, id))
  }

  /** Смена статуса: issued / sent / paid / cancelled (draft тоже допустим) */
  static async setStatus(id: number, status: unknown): Promise<InvoiceDTO> {
    if (!isValidInvoiceStatus(status)) {
      throw createError({ statusCode: 400, message: 'Недопустимый статус счёта' })
    }

    const [existing] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1)
    if (!existing) {
      throw createError({ statusCode: 404, message: 'Счёт не найден' })
    }
    if (existing.status === status) {
      throw createError({ statusCode: 400, message: 'Статус уже установлен' })
    }

    const now = nowDateTime()
    await db
      .update(invoices)
      .set({
        status,
        statusDate: now,
        paidAt: status === 'paid' ? now : null,
        updatedAt: now,
      })
      .where(eq(invoices.id, id))

    const [row] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1)
    if (!row) throw createError({ statusCode: 404, message: 'Счёт не найден' })

    await syncObjectInvoice(id, row)

    const dto = await this.getById(id)
    if (!dto) throw createError({ statusCode: 404, message: 'Счёт не найден' })
    return dto
  }

  /** Копия счёта: новый номер на сегодня, статус «черновик» */
  static async duplicate(id: number, userId?: number | null): Promise<InvoiceDTO> {
    const source = await this.getById(id)
    if (!source) {
      throw createError({ statusCode: 404, message: 'Счёт не найден' })
    }

    const today = todayIsoDate()

    return this.create({
      invoiceDate: today,
      sellerKey: source.sellerKey,
      bankKey: source.bankKey,
      bankAccount: source.bankAccount,
      showCorrAccount: source.showCorrAccount,
      status: 'draft',
      buyerName: source.buyerName,
      buyerFullName: source.buyerFullName,
      buyerInn: source.buyerInn,
      buyerKpp: source.buyerKpp,
      buyerOgrn: source.buyerOgrn,
      buyerType: source.buyerType,
      buyerAddress: source.buyerAddress,
      buyerStatus: source.buyerStatus,
      vatEnabled: source.vatEnabled,
      vatRate: source.vatRate,
      purposeKind: source.purposeKind,
      paymentPurpose: source.paymentPurpose,
      contractNumber: source.contractNumber,
      contractDate: source.contractDate,
      comment: source.comment,
      // Объект копируем как контекст, но синхронизацию НЕ включаем:
      // иначе в чек-листе объекта молча появится вторая строка-дубль.
      objectId: source.objectId,
      syncWithObject: false,
      items: source.items.map(item => ({
        name: item.name,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        isHeading: item.isHeading,
      })),
    }, userId)
  }
}
