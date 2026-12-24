// server/api/works/agreements/index.get.ts
import { defineEventHandler, getQuery, createError } from 'h3'
import { eq, inArray } from 'drizzle-orm'
import { alias } from 'drizzle-orm/mysql-core'
import { db } from '../../../db'
import { workAgreements, masters, workers, subcontractors } from '../../../db/schema'
import {
  canViewWorkAgreements,
  canSeeAdminComment,
  getAgreementPercent,
  isAgreementFullyAccepted,
  round2,
  round3
} from '../../../utils/workAgreements'

// Алиас для self-join: родительская прайс-карточка дубля-заявки
const parentAgreements = alias(workAgreements, 'parent_agreements')

export default defineEventHandler(async (event) => {
  if (!await canViewWorkAgreements(event)) {
    throw createError({
      statusCode: 403,
      message: 'Недостаточно прав для просмотра договорённостей'
    })
  }

  const query = getQuery(event)

  const objectId = Number(query.objectId || 0)

  if (!objectId) {
    throw createError({
      statusCode: 400,
      message: 'Не указан объект'
    })
  }

  const rows = await db
    .select({
      agreement: workAgreements,
      parentTitle: parentAgreements.title
    })
    .from(workAgreements)
    .leftJoin(parentAgreements, eq(workAgreements.parentAgreementId, parentAgreements.id))
    .where(eq(workAgreements.objectId, objectId))

  const canSeeAdmin = await canSeeAdminComment(event)

  // Собираем ID контрагентов для подгрузки имён
  const masterIds = rows
    .filter(r => r.agreement.contractorType === 'master' && r.agreement.contractorId)
    .map(r => r.agreement.contractorId as number)

  const workerIds = rows
    .filter(r => r.agreement.contractorType === 'worker' && r.agreement.contractorId)
    .map(r => r.agreement.contractorId as number)

  const subcontractorIds = rows
    .filter(r => r.agreement.contractorType === 'subcontractor' && r.agreement.contractorId)
    .map(r => r.agreement.contractorId as number)

  // Подгружаем имена контрагентов
  const [mastersList, workersList, subcontractorsList] = await Promise.all([
    masterIds.length > 0
      ? db
          .select({ id: masters.id, name: masters.name })
          .from(masters)
          .where(inArray(masters.id, masterIds))
      : [],
    workerIds.length > 0
      ? db
          .select({ id: workers.id, name: workers.name })
          .from(workers)
          .where(inArray(workers.id, workerIds))
      : [],
    subcontractorIds.length > 0
      ? db
          .select({ id: subcontractors.id, name: subcontractors.name })
          .from(subcontractors)
          .where(inArray(subcontractors.id, subcontractorIds))
      : []
  ])

  // Создаём мапы для быстрого поиска имён
  const masterMap = new Map(mastersList.map(m => [m.id, m.name]))
  const workerMap = new Map(workersList.map(w => [w.id, w.name]))
  const subcontractorMap = new Map(subcontractorsList.map(s => [s.id, s.name]))

  return rows.map(({ agreement, parentTitle }) => {
    const volume = agreement.unitPriceOnly ? null : Number(agreement.volume || 0)
    const acceptedVolume = Number(agreement.acceptedVolume || 0)
    const agreedAmount = Number(agreement.agreedAmount || 0)
    const acceptedAmount = Number(agreement.acceptedAmount || 0)

    // Определяем имя контрагента
    let contractorName: string | null = null

    if (agreement.contractorType === 'master' && agreement.contractorId) {
      contractorName = masterMap.get(agreement.contractorId) || null
    } else if (agreement.contractorType === 'worker' && agreement.contractorId) {
      contractorName = workerMap.get(agreement.contractorId) || null
    } else if (agreement.contractorType === 'subcontractor' && agreement.contractorId) {
      contractorName = subcontractorMap.get(agreement.contractorId) || null
    }

    return {
      ...agreement,

      volume,
      acceptedVolume,
      agreedAmount,
      acceptedAmount,

      remainingVolume: volume == null ? null : round3(volume - acceptedVolume),
      remainingAmount: round2(agreedAmount - acceptedAmount),

      percent: getAgreementPercent({
        volume,
        acceptedVolume
      }),

      isFullyAccepted: isAgreementFullyAccepted({
        volume,
        acceptedVolume
      }),

      contractorName,

      // Название прайс-карточки, из которой пришла заявка (дубль)
      parentTitle: parentTitle || null,

      adminComment: canSeeAdmin ? agreement.adminComment : null
    }
  })
})
