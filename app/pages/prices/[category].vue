<template>
  <PagesPublicRemontPomescheniyUiBreadcrumbs :items="breadcrumbItems" />
  <div class="wrap">
    <PagesPublicPrices
      :categories="categories"
      :active-category="currentSlug"
    />
    <UiWidgetsOffer
      title="Делимся своими оптовыми скидками на материал"
      description="Наши клиенты получают лучшие цены на строительные материалы для своего объекта. Так же помогаем в организации закупок и логистики"
      buttonText="Связаться"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePriceStores } from '~/composables/usePriceStores'
import { usePriceSeo } from '~/composables/usePriceSeo'

/**
 * 🔎 Несуществующий раздел отдаёт 404, а не 200 с fallback-заголовком.
 * Проверка живёт в middleware: только оттуда можно повлиять на HTTP-статус
 * (см. app/middleware/price-page-exists.ts — там же разбор, почему из setup
 * этого сделать нельзя).
 */
definePageMeta({
  middleware: 'price-page-exists',
})

const { pricePayload, pagesData, currentSlug } = usePriceStores()

const categories = computed(() =>
  (pagesData.value ?? []).map(page => ({
    id: page.id,
    name: page.title,
    slug: page.slug,
  })),
)

/**
 * ⚠️ Средний уровень «Цены» убран намеренно.
 *
 * Он вёл на `/prices/otdelochnye-raboty`, то есть на ту же страницу, на которой
 * рендерился (для основной категории) — крошки ссылались сами на себя, и этот
 * self-URL уезжал в BreadcrumbList (см. usePriceSeo). Для остальных разделов
 * уровень дублировал переход, который и так есть в блоке навигации по разделам
 * (`prices/ui/Navigation.vue`). Теперь крошки: Главная → раздел — ровно два
 * уровня, столько же в JSON-LD.
 */
const breadcrumbItems = computed(() => {
  const currentCategory = categories.value.find(c => c.slug === currentSlug.value)
  return [
    { label: 'Главная', to: '/' },
    { label: currentCategory?.name ?? 'Прайс-лист' },
  ]
})

// Передаём computed, а не currentSlug.value: композабл должен сам следить
// за сменой slug, иначе при переходе между категориями мета остаётся старой.
usePriceSeo(currentSlug, pricePayload, pagesData)
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;

.wrap {
  margin: 2.5em 5px 0;

  @media (max-width: 840px) {
    margin: 1.5em 5px 0;
  }
}
</style>