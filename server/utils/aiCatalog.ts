// server/utils/aiCatalog.ts
/**
 * 🤖 ARD-каталог (Agentic Resource Discovery) — `/.well-known/ard.json`.
 *
 * Зачем: Lighthouse 13.5+ (аудит `ard-schema`) и PageSpeed Insights проверяют
 * манифест ресурсов для ИИ-агентов. Без файла аудит падал с сообщением
 * «Недействительная схема (ai-catalog.json): не удалось загрузить файл каталога».
 *
 * Схема (ARD v0.91 + AI Catalog 1.0):
 *  - корень: `specVersion: "1.0"` (требует только ai-catalog-схема), `host`
 *    (опционален, но с ним каталог понятнее реестрам) и `entries`;
 *  - запись: `identifier` (URN `urn:air:<домен>:<namespace>:<имя>`),
 *    `displayName`, `type` (IANA media type) и РОВНО одно из `url` / `data`;
 *  - `representativeQueries` — 2–5 естественных вопросов, по которым реестры
 *    строят семантический индекс (без них аудит даёт warning).
 *
 * ⚠️ Один и тот же документ отдаётся по двум путям:
 *  - `/.well-known/ard.json` — актуальный адрес по ARD §5.1;
 *  - `/.well-known/ai-catalog.json` — legacy-путь, который ещё проверяет
 *    текущая версия PageSpeed Insights. Лишние корневые поля ARD игнорирует,
 *    поэтому `specVersion` не мешает и актуальной схеме.
 *
 * ⚠️ `type: "text/plain"` для llms-документов Lighthouse помечает как
 * «unrecognized media type outside application/*» (score 0.9, без ошибок).
 * Это осознанный выбор: в каталоге должны быть реально полезные агенту файлы,
 * а не только `application/xml` sitemap.
 */
import { setResponseHeader, setResponseStatus, type H3Event } from 'h3'
import { COMPANY } from 'shared/constants/company'

/** Путь актуального ARD-манифеста (используется в Link-заголовке и документации). */
export const ARD_CATALOG_PATH = '/.well-known/ard.json'

export interface AiCatalogEntry {
  /** RFC 8141 URN: `urn:air:<publisher>:<namespace>:<name>`. */
  identifier: string
  /** Человекочитаемое название ресурса. */
  displayName: string
  /** IANA media type ресурса (например, `text/plain`, `application/xml`). */
  type: string
  /** URL документа с описанием ресурса (взаимоисключающе с `data`). */
  url: string
  /** Короткое описание для семантического индекса. */
  description: string
  /** Теги для фильтрации в реестрах. */
  tags?: string[]
  /** 2–5 естественных вопросов, на которые отвечает ресурс. */
  representativeQueries: string[]
}

export interface AiCatalogManifest {
  specVersion: '1.0'
  host: {
    displayName: string
    identifier: string
    documentationUrl: string
    logoUrl: string
  }
  entries: AiCatalogEntry[]
}

/** Адрес сайта без завершающего слэша — как в llmsHttp.ts. */
function resolveSiteUrl(): string {
  const config = useRuntimeConfig()
  return String(config.public.siteUrl || COMPANY.siteUrl).replace(/\/+$/, '')
}

/**
 * Собирает манифест под конкретный адрес сайта (в dev — localhost).
 *
 * @param siteUrl база без завершающего слэша; по умолчанию — runtimeConfig
 */
export function buildAiCatalog(siteUrl: string = resolveSiteUrl()): AiCatalogManifest {
  const url = (path: string): string => `${siteUrl}${path}`

  return {
    specVersion: '1.0',
    host: {
      displayName: COMPANY.name,
      identifier: siteUrl,
      documentationUrl: url('/llms.txt'),
      logoUrl: url('/logo.png')
    },
    entries: [
      {
        identifier: 'urn:air:glavprofi.ru:docs:llms-txt',
        displayName: 'ГлавПрофи — краткая документация для ИИ-агентов',
        type: 'text/plain',
        url: url('/llms.txt'),
        description: 'Компания, услуги, ориентировочные цены, контакты и ссылки на markdown-страницы сайта.',
        tags: ['ремонт', 'отделка', 'коммерческие помещения', 'Рязань'],
        representativeQueries: [
          'Чем занимается ГлавПрофи',
          'Сколько стоит ремонт офиса в Рязани',
          'Как связаться с ГлавПрофи'
        ]
      },
      {
        identifier: 'urn:air:glavprofi.ru:docs:llms-full',
        displayName: 'ГлавПрофи — полная документация и прайс-лист',
        type: 'text/plain',
        url: url('/llms-full.txt'),
        description: 'Полная версия документации: все позиции прайс-листа с ценами и единицами измерения.',
        tags: ['прайс-лист', 'цены', 'смета', 'ремонт'],
        representativeQueries: [
          'Прайс-лист ГлавПрофи по видам работ',
          'Сколько стоит штукатурка стен за квадратный метр',
          'Цены на электромонтажные работы в Рязани'
        ]
      },
      {
        identifier: 'urn:air:glavprofi.ru:docs:sitemap',
        displayName: 'ГлавПрофи — карта сайта',
        type: 'application/xml',
        url: url('/sitemap.xml'),
        description: 'Полный список HTML-страниц сайта: услуги, цены, проекты, контакты.',
        tags: ['sitemap', 'страницы', 'услуги'],
        representativeQueries: [
          'Какие страницы есть на сайте ГлавПрофи',
          'Список услуг и разделов прайса ГлавПрофи'
        ]
      }
    ]
  }
}

/**
 * Отдаёт манифест с корректными заголовками (GET/HEAD).
 *
 * ⚠️ Ответ не должен зависеть от БД: Lighthouse скачивает манифест с таймаутом
 * 2 с (`fetchResource`), поэтому здесь только константы.
 */
export function sendAiCatalog(event: H3Event): string {
  if (event.method !== 'GET' && event.method !== 'HEAD') {
    setResponseStatus(event, 405)
    setResponseHeader(event, 'Allow', 'GET, HEAD')
    return 'Method Not Allowed'
  }

  setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8')
  // Каталог меняется только с деплоем — кэш на час + сутки SWR.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400')

  return `${JSON.stringify(buildAiCatalog(), null, 2)}\n`
}
