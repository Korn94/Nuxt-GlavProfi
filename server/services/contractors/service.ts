// server/services/contractors/service.ts
import { db } from '../../db'
import { users } from '../../db/schema'
import { eq, and, inArray } from 'drizzle-orm'
import { ContractorRepository } from './repository'
import type { ContractorType, ContractorDTO, ContractorCreateInput, ContractorUpdateInput } from '~/types/contractors'
import { ContractorNotFoundError, SUBCONTRACTOR_REQUISITE_FIELDS } from '~/types/contractors'
import { validateSubcontractorRequisites } from '../../utils/contractorRequisites'

export class ContractorService {
  // ── GET BY TYPE (с поддержкой фильтрации по isActive) ─────────────────
  static async getByTypeDTO(type: ContractorType, activeOnly = true): Promise<ContractorDTO[]> {
    const contractors = await ContractorRepository.findByType(type, { isActive: activeOnly ? true : undefined })
    
    const userIds = contractors
      .map(c => c.userId)
      .filter((id): id is number => id !== null)
    
    let usersMap = new Map()
    if (userIds.length > 0) {
      const userRecords = await db
        .select()
        .from(users)
        .where(inArray(users.id, userIds))
      
      usersMap = new Map(userRecords.map(u => [u.id, u]))
    }

    return contractors.map(contractor => {
      const user = contractor.userId ? usersMap.get(contractor.userId) : null
      return this.toDTO(contractor, user ? {
        id: user.id,
        name: user.name,
        login: user.login,
        role: user.role
      } : null)
    })
  }

  // ── GET ONE (полная информация) ───────────────────────────────────────
  static async getFullDTO(type: ContractorType, id: number): Promise<ContractorDTO | null> {
    const contractor = await ContractorRepository.findById(type, id)
    if (!contractor) return null

    let user = null
    if (contractor.userId) {
      const [userData] = await db
        .select()
        .from(users)
        .where(eq(users.id, contractor.userId))
      
      if (userData) {
        user = {
          id: userData.id,
          name: userData.name,
          login: userData.login,
          role: userData.role
        }
      }
    }

    return this.toDTO(contractor, user)
  }

  // ── GET BY USER ID ────────────────────────────────────────────────────
  static async getByUserIdDTO(userId: number): Promise<{ type: ContractorType; contractor: ContractorDTO } | null> {
    const types: ContractorType[] = ['master', 'worker', 'foreman', 'office', 'subcontractor']
    
    for (const type of types) {
      const contractor = await ContractorRepository.findByUserId(type, userId)
      if (contractor) {
        const dto = await this.getFullDTO(type, contractor.id)
        return { type, contractor: dto! }
      }
    }
    
    return null
  }

  // ── CREATE (isActive по умолчанию true) ───────────────────────────────
  static async create(type: ContractorType, input: ContractorCreateInput): Promise<ContractorDTO> {
    if (type === 'subcontractor') {
      const requisitesError = validateSubcontractorRequisites(input as Record<string, any>)
      if (requisitesError) throw new Error(requisitesError)
    }

    const contractor = await ContractorRepository.create(type, {
      ...input,
      isActive: input.isActive ?? true // ✅ По умолчанию активен
    })
    
    const dto = await this.getFullDTO(type, contractor.id)
    
    if (!dto) throw new Error('Failed to create contractor')
    
    return dto
  }

  // ── UPDATE (поддержка isActive) ───────────────────────────────────────
  static async update(
    type: ContractorType,
    id: number,
    input: ContractorUpdateInput
  ): Promise<ContractorDTO> {
    if (type === 'subcontractor') {
      const requisitesError = validateSubcontractorRequisites(input as Record<string, any>)
      if (requisitesError) throw new Error(requisitesError)
    }

    const contractor = await ContractorRepository.update(type, id, input)
    
    if (!contractor) {
      throw new ContractorNotFoundError(type, id)
    }

    const dto = await this.getFullDTO(type, id)
    
    if (!dto) throw new Error('Failed to update contractor')
    
    return dto
  }

  // ── DELETE (без изменений) ────────────────────────────────────────────
  static async delete(type: ContractorType, id: number): Promise<void> {
    const contractor = await ContractorRepository.findById(type, id)
    
    if (!contractor) {
      throw new ContractorNotFoundError(type, id)
    }

    const balance = parseFloat(String(contractor.balance))
    if (balance > 0) {
      throw new Error(`Cannot delete contractor with positive balance: ${balance}`)
    }

    if (contractor.userId) {
      await db.update(users)
        .set({ contractorId: null, contractorType: null })
        .where(eq(users.id, contractor.userId))
    }

    const deleted = await ContractorRepository.delete(type, id)
    
    if (!deleted) {
      throw new Error('Failed to delete contractor')
    }
  }

  // ── BALANCE OPERATIONS (без изменений) ────────────────────────────────
  static async addBalance(type: ContractorType, id: number, amount: string | number): Promise<ContractorDTO> {
    const contractor = await ContractorRepository.addBalance(type, id, amount)
    
    if (!contractor) {
      throw new ContractorNotFoundError(type, id)
    }

    const dto = await this.getFullDTO(type, id)
    if (!dto) throw new Error('Failed to add balance')
    
    return dto
  }

  static async subtractBalance(type: ContractorType, id: number, amount: string | number): Promise<ContractorDTO> {
    const contractor = await ContractorRepository.findById(type, id)
    
    if (!contractor) {
      throw new ContractorNotFoundError(type, id)
    }

    const numAmount = parseFloat(String(amount))
    const currentBalance = parseFloat(String(contractor.balance))

    if (currentBalance - numAmount < 0) {
      throw new Error(`Insufficient balance. Current: ${contractor.balance}, Required: ${amount}`)
    }

    const updated = await ContractorRepository.subtractBalance(type, id, amount)
    
    if (!updated) {
      throw new Error('Failed to subtract balance')
    }

    const dto = await this.getFullDTO(type, id)
    if (!dto) throw new Error('Failed to subtract balance')
    
    return dto
  }

  // ── Быстрый переключатель isActive (новый метод) ──────────────────────
  static async toggleActive(type: ContractorType, id: number): Promise<{ isActive: boolean }> {
    const contractor = await ContractorRepository.findById(type, id)
    
    if (!contractor) {
      throw new ContractorNotFoundError(type, id)
    }
    
    const updated = await ContractorRepository.update(type, id, {
      isActive: !contractor.isActive
    })
    
    // ✅ ПРОВЕРКА: если update вернул null — выбрасываем ошибку
    if (!updated) {
      throw new Error(`Failed to toggle isActive for ${type} contractor ${id}`)
    }
    
    return { isActive: updated.isActive }
  }

  // ── DTO Mapper (добавлен isActive) ────────────────────────────────────
  private static toDTO(
    contractor: any,
    user: any = null
  ): ContractorDTO {
        const dto: ContractorDTO = {
      id: contractor.id,
      type: contractor.type,
      name: contractor.name,
      phone: contractor.phone || null,
      comment: contractor.comment || null,
      balance: String(contractor.balance || '0'),
      userId: contractor.userId || null,
      dailyRate: String(contractor.dailyRate ?? 0), // ✅ Ставка (₽/день); 0 = скрыт из подневки
      isActive: contractor.isActive ?? true, // ✅ Добавляем в DTO
      createdAt: contractor.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: contractor.updatedAt?.toISOString() || new Date().toISOString(),
      user: user || undefined
    }

    // 🧾 Подрядчик: реквизиты юрлица/ИП + e-mail (только для типа subcontractor)
    if (contractor.type === 'subcontractor') {
      dto.email = contractor.email ?? null
      const requisites = dto as Record<string, any>
      for (const field of SUBCONTRACTOR_REQUISITE_FIELDS) {
        requisites[field] = contractor[field] ?? null
      }
    }

    return dto
  }
}
