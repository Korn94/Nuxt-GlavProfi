// server/api/portfolio/[slug]/index.get.ts
import { eventHandler, createError } from 'h3'
import { db } from '../../../db'
import { portfolioCases } from '../../../db/schema'
import { eq } from 'drizzle-orm'
import {
  PORTFOLIO_CASE_CACHE_GROUP,
  PORTFOLIO_CASE_CACHE_NAME,
  portfolioCaseCacheId
} from '../../../utils/portfolioCaseCache'

const handler = eventHandler(async (event) => {
  const params = event.context.params
  if (!params || !params.slug) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing case slug in request parameters'
    })
  }
  
  const slug = params.slug
  
  const [caseData] = await db
    .select()
    .from(portfolioCases)
    .where(eq(portfolioCases.slug, slug))
  
  if (!caseData) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Case not found'
    })
  }
  
  return caseData
})

// SWR-кэш: при кратковременном сбое источника отдаём закэшированный ответ
// вместо HTTP 500 (защита от "Ошибка 500 | ГлавПрофи" в индексе Яндекса).
//
// ⚠️ Ключ кэша — slug кейса, а не хэш URL (как по умолчанию в Nitro):
// - записи можно адресно удалять после мутаций (см. utils/portfolioCaseCache.ts),
//   иначе публичная страница и форма редактирования до 5 минут показывают
//   старый текст после сохранения кейса;
// - `?cache-bust`/`?t=…` не создают дубли записей.
export default defineCachedEventHandler(handler, {
  group: PORTFOLIO_CASE_CACHE_GROUP,
  name: PORTFOLIO_CASE_CACHE_NAME,
  getKey: (event) => portfolioCaseCacheId(event.context.params?.slug || ''),
  swr: true,
  maxAge: 300,
  staleMaxAge: 3600,
})
