<template>
  <PagesPublicProjectsCasePage
    v-if="caseData"
    :case-data="caseData"
    :images="images"
    :works="works"
    :related="related"
    :neighbors="neighbors"
  />
  <div v-else-if="loading" class="loading">Загрузка...</div>
  <div v-else-if="loadError" class="error">{{ loadError }}</div>
  <div v-else-if="error" class="error">{{ error }}</div>
</template>

<script setup>
const route = useRoute()
const slug = route.params.slug

const { data, pending: loading, error } = await useAsyncData(
  `case-${slug}`,
  async () => {
    let caseData = null
    let loadError = null

    try {
      caseData = await $fetch(`/api/portfolio/${slug}`)
    } catch (err) {
      // 404 — кейс действительно не существует: оставляем честный 404 (error.vue)
      if (err?.statusCode === 404 || err?.statusCode === 400) throw err
      // 5xx / сеть — кратковременный сбой: рендерим 200 с сообщением, а не 500
      loadError = 'Кейс временно недоступен. Пожалуйста, попробуйте ещё раз чуть позже.'
      console.error(`[projects/${slug}] Не удалось загрузить кейс:`, err)
    }

    const [images, works] = await Promise.all([
      $fetch(`/api/portfolio/${slug}/images`).catch(() => []),
      $fetch(`/api/portfolio/${slug}/works`).catch(() => [])
    ])

    // Похожие кейсы и соседи по портфолио грузим в SSR: ссылки должны быть
    // в HTML для поисковиков, а не появляться только после клиентского фетча.
    let related = []
    let neighbors = { prev: null, next: null }

    if (caseData) {
      const [relatedResponse, allCasesResponse] = await Promise.all([
        caseData.category
          ? $fetch('/api/portfolio', {
              // lite=1 — только поля кейса + previewImage: карточкам «похожих»
              // не нужны галереи фото и works (они есть только у текущего кейса)
              query: { lite: 1, categories: caseData.category, limit: 6 }
            }).catch(() => null)
          : null,
        // lite=1 — только поля кейсов, без images/works (см. server/api/portfolio/index.get.ts)
        $fetch('/api/portfolio', {
          query: { lite: 1, limit: 200 }
        }).catch(() => null)
      ])

      related = (relatedResponse?.data || [])
        .filter((project) => project?.slug && project.slug !== slug)
        .slice(0, 4)

      const allCases = allCasesResponse?.data || []
      const currentIndex = allCases.findIndex((project) => project?.slug === slug)
      if (currentIndex !== -1) {
        neighbors = {
          prev: allCases[currentIndex - 1] || null,
          next: allCases[currentIndex + 1] || null
        }
      }
    }

    return { caseData, images, works, related, neighbors, loadError }
  }
)

const caseData = computed(() => data.value?.caseData || null)
const loadError = computed(() => data.value?.loadError || null)
const images = computed(() => data.value?.images || [])
const works = computed(() => data.value?.works || [])
const related = computed(() => data.value?.related || [])
const neighbors = computed(() => data.value?.neighbors || { prev: null, next: null })

// SEO
watchEffect(() => {
  if (!caseData.value) return

  // Для description отдаём приоритет metaDescription из БД (он короче и под SEO)
  const descSource = caseData.value.metaDescription || caseData.value.fullDescription || ''
  const cleanDesc = descSource
    .replace(/<[^>]*>/g, '')
    .trim()

  const seoDescription = cleanDesc.length > 155
    ? cleanDesc.substring(0, 155) + '...'
    : cleanDesc || 'Ремонт коммерческих помещений под ключ в Рязани'

  // SEO-заголовок: кастомный metaTitle из БД или «Название — ремонт коммерческих помещений»
  // (глобальный titleTemplate '%s | ГлавПрофи' из app.vue добавит суффикс сам)
  const caseTitle = caseData.value.metaTitle || `${caseData.value.title} — ремонт коммерческих помещений`
  const ogTitle = caseData.value.metaTitle || caseData.value.title || 'Кейс ГлавПрофи'

  const siteUrl = useRuntimeConfig().public.siteUrl
  const pageUrl = `${siteUrl}/projects/${slug}`

  const mainImage = images.value.find(img => img.type === 'main')

  // 🔥 Формируем URL для картинки
  const mainImageUrl = mainImage?.url
    ? useImageUrl(mainImage.url)
    : '/main/projects.webp'

  // 🔥 Для og:image нужен абсолютный URL
  const ogImageUrl = mainImageUrl.startsWith('http')
    ? mainImageUrl
    : `${siteUrl}${mainImageUrl}`

  // BreadcrumbList отдаём здесь, а компонент крошек рендерим с
  // :microdata="false" — иначе получим два описания одного и того же списка.
  const breadcrumbsJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Портфолио', item: `${siteUrl}/projects` },
      { '@type': 'ListItem', position: 3, name: caseData.value.title, item: pageUrl }
    ]
  }

  const caseJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: caseData.value.title,
    description: seoDescription,
    url: pageUrl,
    image: ogImageUrl,
    datePublished: caseData.value.createdAt || undefined,
    genre: 'Ремонт коммерческих помещений',
    creator: { '@type': 'Organization', name: 'ГлавПрофи', url: siteUrl },
    ...(caseData.value.address
      ? {
          contentLocation: {
            '@type': 'Place',
            name: caseData.value.address,
            address: caseData.value.address
          }
        }
      : {})
  }

  useHead({
    title: caseTitle,
    link: [
      { rel: 'canonical', href: pageUrl }
    ],
    meta: [
      { name: 'description', content: seoDescription },
      { property: 'og:title', content: ogTitle },
      { property: 'og:description', content: seoDescription },
      { property: 'og:image', content: ogImageUrl }, // ← Исправлено
      { property: 'og:image:alt', content: caseData.value.title || 'Ремонт коммерческих помещений' },
      { property: 'og:url', content: pageUrl },
      // Twitter/X и ряд мессенджеров используют twitter-теги — перекрываем глобальные из app.vue
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: ogTitle },
      { name: 'twitter:description', content: seoDescription },
      { name: 'twitter:image', content: ogImageUrl },
    ],
    script: [
      { type: 'application/ld+json', children: JSON.stringify(breadcrumbsJsonLd) },
      { type: 'application/ld+json', children: JSON.stringify(caseJsonLd) }
    ]
  })
})
</script>

<style lang="scss" scoped>
// Состояния загрузки/ошибки этой страницы. Стили перенесены из
// components/pages/public/projects/casePage/index.vue: там они были объявлены
// в scoped-блоке чужого компонента и к разметке страницы примениться не могли.
.loading,
.error {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  color: #666;
  height: 100vh;
  width: 100%;
}

.error {
  color: #ef4444;
}
</style>
