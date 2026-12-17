// server/services/dadata/party.ts
/**
 * 🔎 DaData — реквизиты организации по ИНН/ОГРН.
 *
 * Метод: POST https://suggestions.dadata.ru/suggestions/api/4_1/rs/findById/party
 * Авторизация: `Authorization: Token <DADATA_API_KEY>` (API-ключ, НЕ секретный).
 *
 * ⚠️ Запрос выполняется только на сервере (прокси /api/dadata/party),
 * чтобы API-ключ не попадал в браузер.
 *
 * Ответ кэшируется в памяти (lru-cache) на сутки — реквизиты меняются редко.
 */
import { createError } from 'h3'
import { LRUCache } from 'lru-cache'
import type { DadataBuyerRequisites } from 'shared/types/invoices'

const DADATA_FIND_PARTY_URL =
  'https://suggestions.dadata.ru/suggestions/api/4_1/rs/findById/party'

interface DadataPartyData {
  inn?: string
  kpp?: string
  ogrn?: string
  type?: string
  name?: {
    full_with_opf?: string
    short_with_opf?: string
    full?: string
    short?: string
  }
  state?: { status?: string }
  address?: { value?: string; unrestricted_value?: string }
  management?: { name?: string; post?: string }
}

interface DadataPartySuggestion {
  value?: string
  unrestricted_value?: string
  data?: DadataPartyData
}

interface DadataFindPartyResponse {
  suggestions?: DadataPartySuggestion[]
}

/** Кэш по очищенному запросу (ИНН/ОГРН), 24 часа */
const cache = new LRUCache<string, DadataBuyerRequisites>({
  max: 300,
  ttl: 1000 * 60 * 60 * 24,
})

function mapPartyToBuyer(
  suggestion: DadataPartySuggestion,
  data: DadataPartyData
): DadataBuyerRequisites {
  const shortName =
    data.name?.short_with_opf ||
    data.name?.short ||
    suggestion.value ||
    ''
  const fullName =
    data.name?.full_with_opf ||
    data.name?.full ||
    shortName

  return {
    name: String(shortName).slice(0, 500),
    fullName: String(fullName).slice(0, 1000),
    inn: String(data.inn || ''),
    kpp: data.kpp || null,
    ogrn: data.ogrn || null,
    type: data.type || null,
    status: data.state?.status || 'UNKNOWN',
    address: data.address?.unrestricted_value || data.address?.value || null,
    managementName: data.management?.name || null,
    managementPost: data.management?.post || null,
  }
}

/**
 * Найти организацию/ИП по ИНН или ОГРН.
 * @throws 400 — пустой запрос; 404 — не найдено; 429 — лимит DaData; 502 — ошибка DaData
 */
export async function findPartyRequisites(
  query: string,
  apiKey: string
): Promise<DadataBuyerRequisites> {
  // DaData ждёт ИНН/ОГРН без пробелов; допускаем ИНН/КПП (через слэш) — берём цифры и слэш
  const cleaned = String(query || '').trim().replace(/\s+/g, '')
  if (!cleaned) {
    throw createError({ statusCode: 400, message: 'Укажите ИНН или ОГРН' })
  }
  if (!/^[\d/]+$/.test(cleaned)) {
    throw createError({ statusCode: 400, message: 'ИНН/ОГРН может содержать только цифры' })
  }
  if (!apiKey) {
    throw createError({
      statusCode: 500,
      message: 'DaData не настроена: добавьте DADATA_API_KEY в .env',
    })
  }

  const cached = cache.get(cleaned)
  if (cached) return cached

  let response: DadataFindPartyResponse
  try {
    const res = await fetch(DADATA_FIND_PARTY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Token ${apiKey}`,
      },
      body: JSON.stringify({ query: cleaned }),
      signal: AbortSignal.timeout(10000),
    })

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw createError({
          statusCode: 502,
          message: 'DaData отклонила запрос: проверьте API-ключ (DADATA_API_KEY)',
        })
      }
      if (res.status === 429) {
        throw createError({
          statusCode: 429,
          message: 'Слишком много запросов к DaData, попробуйте через минуту',
        })
      }
      if (res.status === 400) {
        throw createError({
          statusCode: 400,
          message: 'Некорректный запрос к DaData (проверьте ИНН/ОГРН)',
        })
      }
      throw createError({
        statusCode: 502,
        message: `DaData вернула ошибку ${res.status}`,
      })
    }

    response = (await res.json()) as DadataFindPartyResponse
  } catch (error: any) {
    if (error?.statusCode) throw error
    console.error('[DaData] findById/party error:', error?.message || error)
    throw createError({
      statusCode: 502,
      message: 'Не удалось получить данные из DaData',
    })
  }

  const suggestion = response.suggestions?.[0]
  if (!suggestion || !suggestion.data) {
    throw createError({
      statusCode: 404,
      message: 'Организация не найдена по указанному ИНН/ОГРН',
    })
  }

  const buyer = mapPartyToBuyer(suggestion, suggestion.data)
  cache.set(cleaned, buyer)
  return buyer
}
