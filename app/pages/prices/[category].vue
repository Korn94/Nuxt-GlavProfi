<template>
  <!--
    ⚠️ `:microdata="false"`: крошки этой страницы описаны в JSON-LD
    (usePriceSeo → BreadcrumbList). Микроразметка здесь была бы вторым
    описанием того же списка.
  -->
  <PagesPublicRemontPomescheniyUiBreadcrumbs :items="breadcrumbItems" :microdata="false" />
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

const { pagesData, currentSlug } = usePriceStores()

/**
 * `updatedAt` страницы отдаём в дочерний компонент: бейдж «Обновлено» считает
 * максимум по дереву И по самой странице (shared/utils/priceDates.ts), и без
 * этого поля он расходился бы с `dateModified` в JSON-LD и `lastmod` в sitemap.
 */
const categories = computed(() =>
  (pagesData.value ?? []).map(page => ({
    id: page.id,
    name: page.title,
    slug: page.slug,
    updatedAt: page.updatedAt,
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
// Дерево позиций композабл берёт из Pinia-стора, а не из payload useAsyncData.
usePriceSeo(currentSlug, pagesData)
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