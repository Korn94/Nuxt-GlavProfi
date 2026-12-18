// server/services/yandexWebmaster/pages.ts
/**
 * 🗺️ Список публичных страниц сайта — из собственного /sitemap.xml
 * (статические страницы + /prices/* + /projects/*, кабинет и служебные уже исключены).
 *
 * Внутренний $fetch Nitro идёт в обработчик напрямую (без сети), кэш — 10 минут.
 */

const CACHE_TTL_MS = 10 * 60 * 1000
const MAX_PATH_LENGTH = 255

let cache: { at: number; paths: string[] } | null = null

function toPath(loc: string): string | null {
  try {
    const pathname = new URL(loc, 'https://glavprofi.ru').pathname
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
    return path.startsWith('/') && path.length <= MAX_PATH_LENGTH ? path : null
  } catch {
    return null
  }
}

function extractLocs(xml: string, tag: 'url' | 'sitemap'): string[] {
  const result: string[] = []
  const blockPattern = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g')
  for (const block of xml.matchAll(blockPattern)) {
    const loc = block[1]?.match(/<loc>\s*([^<\s]+)\s*<\/loc>/)
    if (loc?.[1]) result.push(loc[1].replace(/&amp;/g, '&'))
  }
  return result
}

async function readSitemap(location: string, depth = 0): Promise<string[]> {
  const xml = await $fetch<string>(location, { responseType: 'text' })
  const paths: string[] = []

  // sitemap-index (на случай, если карта сайта разобьётся на части)
  if (depth < 2 && xml.includes('<sitemapindex')) {
    for (const loc of extractLocs(xml, 'sitemap')) {
      const child = toPath(loc)
      if (child) paths.push(...await readSitemap(child, depth + 1))
    }
    return paths
  }

  for (const loc of extractLocs(xml, 'url')) {
    const path = toPath(loc)
    if (path) paths.push(path)
  }
  return paths
}

/** Уникальные пути публичных страниц (отсортированы по алфавиту) */
export async function listPublicPaths(force = false): Promise<string[]> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.paths

  try {
    const paths = [...new Set(await readSitemap('/sitemap.xml'))].sort((a, b) => a.localeCompare(b))
    cache = { at: Date.now(), paths }
    return paths
  } catch (error) {
    console.error('[AnalyticsYandex] ❌ Не удалось прочитать sitemap.xml:', error)
    // Лучше устаревший список, чем пустая страница
    return cache?.paths ?? []
  }
}
