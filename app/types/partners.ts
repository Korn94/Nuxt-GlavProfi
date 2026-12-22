// app/types/partners.ts
import type { PartnerLeadStatus, PartnerLeadClientAwareness } from 'shared/constants/partners'

export interface Partner {
  id: number
  userId: number | null
  /** Тип партнёра: 'realtor' | 'designer' (см. shared/constants/partners.ts) */
  type?: string | null
  companyName: string | null
  contactPerson: string | null
  phone: string | null
  email: string | null
  comment: string | null
  isActive: boolean
  createdAt: string | Date | null
  updatedAt: string | Date | null
  // Агрегированные/связанные поля (приходят из API)
  login?: string | null
  userName?: string | null
  leadsCount?: number
}

/**
 * Тело запроса на передачу клиента партнёром: POST /api/partner/leads.
 * partnerId не передаём — сервер берёт его из сессии.
 */
export interface PartnerLeadCreatePayload {
  clientName: string
  clientPhone: string
  objectAddress?: string
  /** Площадь объекта, м² (пустое значение → null) */
  objectArea?: number | null
  /** Короткая задача клиента: что нужно сделать на объекте */
  description?: string
  /**
   * Знает ли клиент о рекомендации (см. shared/constants/partners.ts).
   * Сохраняется в partner_leads.client_awareness и видно менеджеру в админке.
   */
  clientAwareness?: PartnerLeadClientAwareness
}

export interface PartnerLead {
  id: number
  leadNumber: string
  partnerId: number
  objectId: number | null
  clientName: string
  clientPhone: string
  objectAddress: string | null
  objectArea: string | null
  description: string | null
  /** Знает ли клиент о рекомендации (см. shared/constants/partners.ts) */
  clientAwareness: PartnerLeadClientAwareness
  status: PartnerLeadStatus
  contractAmount: string | null
  rewardAmount: string
  createdAt: string | Date | null
  updatedAt: string | Date | null
  // Приходит из API (join с объектом)
  objectName?: string | null
}