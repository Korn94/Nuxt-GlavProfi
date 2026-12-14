// server/api/portfolio/index.get.ts
import { eventHandler, createError, getQuery, setHeader } from 'h3'
import { db } from '../../db'
import { portfolioCases, portfolioImages, portfoCaseWorks } from '../../db/schema'
import { eq, and, inArray, sql } from 'drizzle-orm'

// Допустимые категории
const validCategories = [
  'Все',
  'Кафе',
  'Магазины',
  'Клиники',
  'Банки',
  'Фитнес',
  'Салоны',
  'Офисы',
  'Производственные',
  'Фасады и Кровля',
  'Прочее'
] as const

type Category = Exclude<typeof validCategories[number], 'Все'>

/** Допустимые типы изображений (совпадают с enum portfolio_images.type) */
const VALID_IMAGE_TYPES = ['main', 'thumbnail', 'gallery', 'before', 'after'] as const
type ImageType = typeof VALID_IMAGE_TYPES[number]

/** Строка изображения в ответе API */
type CaseImageRow = {
  id: number
  caseId: number
  url: string
  type: string
}

/** Поля кейса, которые уходят на клиент (без тяжёлых колонок) */
const CASE_FIELDS = {
  id: portfolioCases.id,
  title: portfolioCases.title,
  space: portfolioCases.space,
  address: portfolioCases.address,
  category: portfolioCases.category,
  order: portfolioCases.order,
  slug: portfolioCases.slug,
  isPublished: portfolioCases.isPublished,
  createdAt: portfolioCases.createdAt
}

/** Собирает кейсы с вложенными images/works (единая точка для обоих сценариев) */
function groupCases(cases: any[], images: any[], works: any[]) {
  const casesMap = new Map()
  cases.forEach(c => {
    casesMap.set(c.id, {
      ...c,
      images: [],
      works: [],
      isPublished: !!c.isPublished
    })
  })

  images.forEach(img => {
    if (casesMap.has(img.caseId)) {
      casesMap.get(img.caseId).images.push({
        id: img.id,
        url: img.url,
        type: img.type
      })
    }
  })

  works.forEach(w => {
    if (casesMap.has(w.caseId)) {
      casesMap.get(w.caseId).works.push({
        id: w.id,
        workType: w.workType,
        value: w.value
      })
    }
  })

  return Array.from(casesMap.values())
}

/**
 * Изображения кейсов с фильтром по типам и лимитом «на кейс на тип».
 *
 * Зачем: у кейсов в БД десятки-сотни фото (fora-bank: 215 before + 142 after),
 * а блокам «Фото до и после» нужно максимум 5 на каждую сторону
 * (см. app/components/pages/public/remontPomescheniy/ui/BeforeAfterGallery.vue).
 * Отдавать всё — это ~140 КБ в payload каждой страницы.
 *
 * @param caseIds       кейсы, для которых грузим изображения
 * @param types         типы изображений (пустой массив — все типы)
 * @param perTypeLimit  максимум изображений на кейс на тип (0 — без лимита)
 */
async function loadCaseImages(
  caseIds: number[],
  types: ImageType[],
  perTypeLimit: number
): Promise<CaseImageRow[]> {
  if (caseIds.length === 0) return []

  const where = types.length > 0
    ? and(inArray(portfolioImages.caseId, caseIds), inArray(portfolioImages.type, types))
    : inArray(portfolioImages.caseId, caseIds)

  const rows = await db
    .select({
      id: portfolioImages.id,
      caseId: portfolioImages.caseId,
      url: portfolioImages.url,
      type: portfolioImages.type
    })
    .from(portfolioImages)
    .where(where)
    .orderBy(portfolioImages.order)

  if (perTypeLimit <= 0) return rows

  // Лимит «на кейс на тип» без оконных функций MySQL: строки уже упорядочены
  // по `order`, поэтому просто оставляем первые N каждого типа.
  const counters = new Map<string, number>()
  return rows.filter((image) => {
    const key = `${image.caseId}:${image.type}`
    const used = counters.get(key) ?? 0
    if (used >= perTypeLimit) return false
    counters.set(key, used + 1)
    return true
  })
}

/** Прикрепляет изображения (id/url/type) к кейсам — без works, для lite-режима */
function attachImages<T extends { id: number }>(cases: T[], images: CaseImageRow[]) {
  const byCase = new Map<number, CaseImageRow[]>()
  images.forEach((image) => {
    const list = byCase.get(image.caseId) ?? []
    list.push(image)
    byCase.set(image.caseId, list)
  })

  return cases.map((item) => ({
    ...item,
    images: (byCase.get(item.id) ?? []).map((image) => ({
      id: image.id,
      url: image.url,
      type: image.type
    }))
  }))
}

/**
 * Главное фото для превью кейса (prev/next).
 * Берём `type = 'main'`, а если его нет — первое доступное изображение.
 * Один запрос на весь список, чтобы не дёргать /images для каждого кейса.
 */
async function getCasePreviewImages(caseIds: number[]): Promise<Map<number, string>> {
  const previewByCase = new Map<number, string>()
  if (caseIds.length === 0) return previewByCase

  const images = await db
    .select({
      caseId: portfolioImages.caseId,
      url: portfolioImages.url,
      type: portfolioImages.type
    })
    .from(portfolioImages)
    .where(inArray(portfolioImages.caseId, caseIds))
    .orderBy(portfolioImages.order)

  images.forEach((image) => {
    const current = previewByCase.get(image.caseId)
    // main важнее первого попавшегося; если main ещё не встретили — запоминаем
    if (!current || image.type === 'main') {
      previewByCase.set(image.caseId, image.url)
    }
  })

  return previewByCase
}

/** Добавляет к кейсам поле `previewImage` (URL главного фото или null) */
function withPreviewImage<T extends { id: number }>(cases: T[], previews: Map<number, string>) {
  return cases.map((item) => ({
    ...item,
    previewImage: previews.get(item.id) || null
  }))
}

export default eventHandler(async (event) => {
  const query = getQuery(event)
  const pageStr = query.page as string | undefined
  const limitStr = query.limit as string | undefined
  const category = query.category as string | undefined
  // 🔥 Новый параметр: admin=true → возвращать все кейсы
  const isAdminMode = query.admin === 'true' || query.admin === '1'
  // ⚡ lite=1 → только поля кейса без images/works. Нужен странице кейса:
  // по лёгкому списку строятся ссылки «предыдущий/следующий объект»,
  // без выгрузки всех фотографий портфолио в payload каждой страницы.
  const isLite = query.lite === '1' || query.lite === 'true'

  // ⚡ imageTypes=before,after → вернуть в `images` только нужные типы.
  // Блокам «Фото до и после» не нужны gallery/thumbnail, а у крупных кейсов
  // это сотни записей (см. loadCaseImages ниже).
  const imageTypesStr = query.imageTypes as string | undefined
  const requestedImageTypes: ImageType[] = imageTypesStr
    ? imageTypesStr
        .split(',')
        .map((item) => item.trim())
        .filter((item): item is ImageType => VALID_IMAGE_TYPES.includes(item as ImageType))
    : []
  const hasImageFilter = requestedImageTypes.length > 0

  // ⚡ imageLimit=5 → не больше N изображений на кейс на каждый тип.
  // BeforeAfterGallery всё равно рендерит максимум 5 «до» и 5 «после».
  const imageLimitStr = query.imageLimit as string | undefined
  const parsedImageLimit = imageLimitStr ? parseInt(imageLimitStr) : 0
  const imagePerTypeLimit =
    Number.isFinite(parsedImageLimit) && parsedImageLimit > 0 ? parsedImageLimit : 0

  const page = Math.max(1, pageStr ? parseInt(pageStr) : 1)
  const limit = limitStr ? parseInt(limitStr) : 12
  const offset = (page - 1) * limit

  if (isNaN(page) || isNaN(limit) || limit < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid page or limit' })
  }

  // Проверка категории
  let categoryFilter: Category | undefined = undefined
  if (category && category !== 'Все' && validCategories.includes(category as any)) {
    categoryFilter = category as Category
  }

  // 🔥 Новый параметр: categories=Банки,Клиники → фильтр по нескольким категориям.
  // Нужен блоку «Наши реализованные проекты»: основная категория помещения
  // + смежные (см. app/components/.../pageTypes/data/projectsByCategory.ts).
  const categoriesStr = query.categories as string | undefined
  const requestedCategories: Category[] = categoriesStr
    ? categoriesStr
        .split(',')
        .map((item) => item.trim())
        .filter(
          (item): item is Category =>
            item !== 'Все' && validCategories.includes(item as Category)
        )
    : []

  // Итоговое условие фильтрации: одна категория → несколько категорий → без фильтра
  const categoryCondition = categoryFilter
    ? eq(portfolioCases.category, categoryFilter)
    : requestedCategories.length > 0
      ? inArray(portfolioCases.category, requestedCategories)
      : undefined

  // 🔥 Фильтр по публикации: только для публичного режима
  const publishedFilter = isAdminMode ? undefined : eq(portfolioCases.isPublished, true)

  // ⚡ Точечная выборка по slug'ам — главная показывает 2 кейса, а не все 12.
  // Экономит 2 запроса из 5 и примерно половину payload в HTML.
  // Пример: /api/portfolio?slugs=ddx,fora-bank
  const slugsStr = query.slugs as string | undefined
  const requestedSlugs = slugsStr
    ? slugsStr
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : []

  if (requestedSlugs.length > 0) {
    const pickedCases = await db
      .select(CASE_FIELDS)
      .from(portfolioCases)
      .where(and(publishedFilter, inArray(portfolioCases.slug, requestedSlugs)))
      .orderBy(portfolioCases.order, portfolioCases.id)

    const pickedIds = pickedCases.map((c) => c.id)

    // lite: только поля кейсов + главное фото — для ссылок prev/next
    // (+ отфильтрованные изображения, если запрошен `imageTypes`)
    if (isLite) {
      const [previews, liteImages] = await Promise.all([
        getCasePreviewImages(pickedIds),
        hasImageFilter
          ? loadCaseImages(pickedIds, requestedImageTypes, imagePerTypeLimit)
          : Promise.resolve(null)
      ])
      const liteCases = withPreviewImage(pickedCases, previews)

      setHeader(event, 'Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
      return {
        data: liteImages ? attachImages(liteCases, liteImages) : liteCases,
        meta: { page: 1, limit: pickedCases.length, total: pickedCases.length, totalPages: 1 }
      }
    }

    const [pickedImages, pickedWorks] = pickedIds.length
      ? await Promise.all([
          loadCaseImages(pickedIds, requestedImageTypes, imagePerTypeLimit),
          db
            .select({
              id: portfoCaseWorks.id,
              caseId: portfoCaseWorks.caseId,
              workType: portfoCaseWorks.workType,
              value: portfoCaseWorks.value
            })
            .from(portfoCaseWorks)
            .where(inArray(portfoCaseWorks.caseId, pickedIds))
            .orderBy(portfoCaseWorks.order)
        ])
      : [[], []]

    // Публичные данные, меняются редко — можно коротко кэшировать у клиента
    setHeader(event, 'Cache-Control', 'public, max-age=60, stale-while-revalidate=300')

    return {
      data: groupCases(pickedCases, pickedImages, pickedWorks),
      meta: { page: 1, limit: pickedCases.length, total: pickedCases.length, totalPages: 1 }
    }
  }

  // 1. Подсчёт общего количества кейсов
  const [countResult] = await db
    .select({
      count: sql<number>`COUNT(*)`.as('count')
    })
    .from(portfolioCases)
    .where(
      and(
        publishedFilter,
        categoryCondition
      )
    )

  const total = countResult?.count ?? 0
  const totalPages = Math.ceil(total / limit)

  if (total === 0) {
    return {
      data: [],
      meta: { page, limit, total, totalPages }
    }
  }

  // 2. Получаем ID кейсов для текущей страницы
  const idQuery = db
    .select({ id: portfolioCases.id })
    .from(portfolioCases)
    .where(
      and(
        publishedFilter,
        categoryCondition
      )
    )
    .limit(limit)
    .offset(offset)
    .orderBy(portfolioCases.order, portfolioCases.id)

  const caseIdsResult = await idQuery
  const caseIds = caseIdsResult.map(c => c.id)

  if (caseIds.length === 0) {
    return {
      data: [],  // ✅ Исправлено: был синтаксический баг
      meta: { page, limit, total, totalPages }
    }
  }

  // 3. Загружаем поля кейсов + 🔥 isPublished
  const cases = await db
    .select(CASE_FIELDS)
    .from(portfolioCases)
    .where(inArray(portfolioCases.id, caseIds))
    .orderBy(portfolioCases.order, portfolioCases.id)

  // lite: ссылки «предыдущий/следующий объект» строятся по этому списку,
  // images/works не выгружаем — только главное фото для превью
  // (+ отфильтрованные изображения, если запрошен `imageTypes`).
  if (isLite) {
    const [previews, liteImages] = await Promise.all([
      getCasePreviewImages(caseIds),
      hasImageFilter
        ? loadCaseImages(caseIds, requestedImageTypes, imagePerTypeLimit)
        : Promise.resolve(null)
    ])
    const liteCases = withPreviewImage(cases, previews)

    return {
      data: liteImages ? attachImages(liteCases, liteImages) : liteCases,
      meta: { page, limit, total, totalPages }
    }
  }

  // 4. Загружаем изображения (с учётом `imageTypes` / `imageLimit`)
  const images = await loadCaseImages(caseIds, requestedImageTypes, imagePerTypeLimit)

  // 5. Загружаем только нужные поля работ
  const works = await db
    .select({
      id: portfoCaseWorks.id,
      caseId: portfoCaseWorks.caseId,
      workType: portfoCaseWorks.workType,
      value: portfoCaseWorks.value
    })
    .from(portfoCaseWorks)
    .where(inArray(portfoCaseWorks.caseId, caseIds))
    .orderBy(portfoCaseWorks.order)

  // 6. Группируем данные по кейсам (общий хелпер — см. groupCases выше)
  // 7. Возвращаем результат
  return {
    data: groupCases(cases, images, works),
    meta: {
      page,
      limit,
      total,
      totalPages
    }
  }
})
