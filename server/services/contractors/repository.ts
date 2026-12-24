// server/services/contractors/repository.ts
import { db } from '../../db'
import { masters, workers, foremans, offices, subcontractors } from '../../db/schema'
import { eq, and, desc } from 'drizzle-orm'
import type { ContractorType, Contractor, ContractorCreateInput, ContractorUpdateInput } from '~/types/contractors'
import { ContractorNotFoundError, InvalidContractorTypeError } from '~/types/contractors'
import { pickSubcontractorRequisites, normalizeOptionalString } from '../../utils/contractorRequisites'

/**
 * Репозиторий контрагентов
 * Абстракция над 5 таблицами (masters, workers, foremans, offices, subcontractors)
 */
export class ContractorRepository {
  /**
   * Получить таблицу по типу контрагента
   */
  private static getTable(type: ContractorType) {
    const tables = {
      master: masters,
      worker: workers,
      foreman: foremans,
      office: offices,
      subcontractor: subcontractors
    }
    
    if (!tables[type]) {
      throw new InvalidContractorTypeError(type)
    }
    
    return tables[type]
  }

  /**
   * Найти контрагента по ID
   */
  static async findById(type: ContractorType, id: number): Promise<Contractor | null> {
    const table = this.getTable(type)
    
    const [record] = await db
      .select()
      .from(table)
      .where(eq(table.id, id))
    
    if (!record) return null
    
    return {
      ...record,
      type,
      balance: this.normalizeBalance(record.balance)
    }
  }

  /**
   * Найти все контрагентов определённого типа
   * ✅ ДОБАВЛЕНО: поддержка фильтра { isActive?: boolean }
   */
  static async findByType(type: ContractorType, filters?: { isActive?: boolean }): Promise<Contractor[]> {
    const table = this.getTable(type)
    
    // Формируем условия запроса
    const conditions = []
    
    // Если передан фильтр isActive — добавляем в WHERE
    if (filters?.isActive !== undefined) {
      conditions.push(eq(table.isActive, filters.isActive))
    }
    
    // Выполняем запрос с условиями или без
    const query = db.select().from(table)
    const records = conditions.length > 0 
      ? await query.where(and(...conditions))
      : await query
    
    return records.map(r => ({
      ...r,
      type,
      balance: this.normalizeBalance(r.balance)
    }))
  }

  /**
   * Найти контрагента по userId
   */
  static async findByUserId(type: ContractorType, userId: number): Promise<Contractor | null> {
    const table = this.getTable(type)
    
    const [record] = await db
      .select()
      .from(table)
      .where(eq(table.userId, userId))
    
    if (!record) return null
    
    return {
      ...record,
      type,
      balance: this.normalizeBalance(record.balance)
    }
  }

  /**
   * Создать контрагента
   * ✅ ДОБАВЛЕНО: isActive по умолчанию true
   */
  static async create(type: ContractorType, input: ContractorCreateInput): Promise<Contractor> {
    const table = this.getTable(type)
    
    if (!input.name || input.name.trim().length === 0) {
      throw new Error('Contractor name is required')
    }

        const data = {
      name: input.name.trim(),
      phone: input.phone || null,
      comment: input.comment || null,
      balance: this.normalizeBalance(input.balance || '0'),
      userId: input.userId || null,
      dailyRate: input.dailyRate !== undefined ? this.normalizeBalance(input.dailyRate) : undefined, // ✅ Ставка контрагента (₽/день)
      isActive: input.isActive ?? true // ✅ По умолчанию активен
    }

    // 🧾 Подрядчик: реквизиты юрлица/ИП + e-mail (у остальных типов таких колонок нет)
    if (type === 'subcontractor') {
      Object.assign(data, pickSubcontractorRequisites(input as Record<string, any>))
      if (input.email !== undefined) {
        ;(data as Record<string, any>).email = normalizeOptionalString(input.email)
      }
    }

    // @ts-ignore
    await db.insert(table).values(data)

    const [created] = await db
      .select()
      .from(table)
      .orderBy(desc(table.id))  // ✅ Берём последний созданный по ID
      .limit(1)
    
    if (!created) {
      throw new Error('Failed to create contractor')
    }
    
    return {
      ...created,
      type,
      balance: this.normalizeBalance(created.balance)
    }
  }

  /**
   * Обновить контрагента
   * ✅ ДОБАВЛЕНО: поддержка поля isActive в input
   */
  static async update(
    type: ContractorType,
    id: number,
    input: ContractorUpdateInput
  ): Promise<Contractor | null> {
    const table = this.getTable(type)

    const existing = await this.findById(type, id)
    if (!existing) return null

    // Защита от пустого input
    if (!input || typeof input !== 'object') {
      throw new Error('Invalid update data')
    }

    const updates: Record<string, any> = {}

    if (input.name !== undefined && input.name !== null) {
      const nameStr = String(input.name)
      if (nameStr.trim().length === 0) {
        throw new Error('Contractor name cannot be empty')
      }
      updates.name = nameStr.trim()
    }
    
        if (input.phone !== undefined) updates.phone = input.phone
    if (input.comment !== undefined) updates.comment = input.comment
    if (input.balance !== undefined) updates.balance = this.normalizeBalance(input.balance)
    if (input.userId !== undefined) updates.userId = input.userId
    if (input.dailyRate !== undefined) updates.dailyRate = this.normalizeBalance(input.dailyRate) // ✅ Ставка контрагента (₽/день)
    if (input.isActive !== undefined) updates.isActive = input.isActive // ✅ Можно менять отдельно

    // 🧾 Подрядчик: реквизиты юрлица/ИП + e-mail (у остальных типов таких колонок нет)
    if (type === 'subcontractor') {
      Object.assign(updates, pickSubcontractorRequisites(input as Record<string, any>))
      if (input.email !== undefined) {
        updates.email = normalizeOptionalString(input.email)
      }
    }

    updates.updatedAt = new Date()

    // @ts-ignore
    await db.update(table).set(updates).where(eq(table.id, id))

    return this.findById(type, id)
  }

  /**
   * Удалить контрагента
   */
  static async delete(type: ContractorType, id: number): Promise<boolean> {
    const table = this.getTable(type)
    
    const existing = await this.findById(type, id)
    if (!existing) return false

    await db.delete(table).where(eq(table.id, id))
    return true
  }

  /**
   * Обновить баланс контрагента
   */
  static async updateBalance(
    type: ContractorType,
    id: number,
    amount: string | number
  ): Promise<Contractor | null> {
    return this.update(type, id, { balance: amount })
  }

  /**
   * Добавить деньги контрагенту
   */
  static async addBalance(
    type: ContractorType,
    id: number,
    amount: string | number
  ): Promise<Contractor | null> {
    const contractor = await this.findById(type, id)
    if (!contractor) return null

    const newBalance = (parseFloat(String(contractor.balance)) + parseFloat(String(amount))).toFixed(2)
    return this.update(type, id, { balance: newBalance })
  }

  /**
   * Вычесть деньги контрагента
   */
  static async subtractBalance(
    type: ContractorType,
    id: number,
    amount: string | number
  ): Promise<Contractor | null> {
    const contractor = await this.findById(type, id)
    if (!contractor) return null

    const newBalance = (parseFloat(String(contractor.balance)) - parseFloat(String(amount))).toFixed(2)
    return this.update(type, id, { balance: newBalance })
  }

  /**
   * Нормализовать баланс в число
   */
  private static normalizeBalance(balance: any): number {
    if (typeof balance === 'number') return balance
    if (typeof balance === 'string') return parseFloat(balance)
    if (balance && typeof balance === 'object' && 'toNumber' in balance) {
      return balance.toNumber()
    }
    return 0
  }
}