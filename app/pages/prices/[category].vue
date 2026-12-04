<!-- app\pages\prices\[category].vue -->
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

    <!--
      ❓ FAQ (тёмная секция).

      ⚠️ Данные — `getPricesFaqContent` из data/pricesFaq.ts, ТОТ ЖЕ массив
      уходит в JSON-LD (usePriceSeo → FAQPage). Править тексты можно только
      в pricesFaq.ts: иначе видимый ответ и `acceptedAnswer.text` разойдутся,
      и поисковик получит на странице два разных ответа на один вопрос.
      В ответах допустимы ссылки на соседние прайсы — в JSON-LD они очищаются
      до plain text, поэтому ссылка остаётся кликабельной только здесь.

      Стоит между прайсом и финальным CTA: вопрос «сколько стоит и что входит
      в цену» возникает сразу после просмотра цен, а CTA остаётся последним
      действием на странице (как на главной и на страницах видов работ).
    -->
    <PagesPublicRemontPomescheniyUiFAQBlock
      :title="faq.title"
      :subtitle="faq.subtitle"
      :items="faq.items"
      :footer-note="faq.footerNote"
      id-prefix="prices-faq"
      theme="dark"
    />

    <UiCtaSection
      id="prices-cta"
      layout="center"
      compact-top
      badge="Подробное коммерческое предложение"
      subtitle="Посчитаем объём работ по вашему объекту и отдельно — количество и цену материалов. В КП будет видно, из чего складывается смета, без скрытых позиций."
      button-text="Получить подробное КП"
      @primary-action="openContactModal"
    >
      <template #title>
        Подробное КП с отдельным <span class="accent">расчётом материалов</span>
      </template>

      <template #footer>
        <p class="prices-cta__note">
          Расчёт по вашему объекту. Смета фиксируется в договоре. Рязань и область.
        </p>
      </template>
    </UiCtaSection>

    <Teleport v-if="showContactModal" to="body">
      <UiFormsContactForm
        source="Прайс-лист — подробное КП с расчётом материалов"
        @close="closeContactModal"
        @formSubmitted="closeContactModal"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePriceStores } from '~/composables/usePriceStores'
import { usePriceSeo } from '~/composables/usePriceSeo'
import { trackCtaClick } from '~/composables/visitor/trackerCta'
import { getPricesFaqContent } from '~/components/pages/public/prices/data/pricesFaq'

/**
 * 🔎 Несуществующий раздел отдаёт 404, а не 200 с fallback-заголовком.
 * Проверка живёт в middleware: только оттуда можно повлиять на HTTP-статус
 * (см. app/middleware/price-page-exists.ts — там же разбор, почему из setup
 * этого сделать нельзя).
 */
definePageMeta({
  middleware: 'price-page-exists',
})

const { pagesData, currentSlug, priceCategories } = usePriceStores()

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
 * Тексты FAQ текущего раздела (H2, подзаголовок, вопросы, сноска).
 *
 * `currentSlug` — computed из стора, поэтому при клиентском переходе
 * /prices/plumbing → /prices/electricity блок перерисуется вместе со страницей.
 *
 * 💰 Цены работ в ответах берутся из `priceCategories` — того же дерева
 * `price_items` из БД, что рендерит таблица прайса. Привязка идёт по `id`
 * работы (см. pricesFaq.ts): названия можно переписывать, цена не сломается.
 *
 * Для slug'а, которого нет в словаре (новый раздел завели в CRM), геттер вернёт
 * общий набор вопросов — блок не останется пустым.
 */
const faq = computed(() => getPricesFaqContent(currentSlug.value, priceCategories.value))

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

const showContactModal = ref(false)

/**
 * CTA внизу прайса — заявка на подробное КП с отдельным расчётом материалов.
 *
 * Модалка живёт на странице, а не внутри UiCtaSection: так компонент остаётся
 * презентационным и переиспользуемым, а форма и её источник — локальными.
 */
function openContactModal() {
  trackCtaClick('Прайс-лист — Получить подробное КП', {
    target: 'Прайс-лист — подробное КП с расчётом материалов',
  })
  showContactModal.value = true
}

function closeContactModal() {
  showContactModal.value = false
}
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;

.wrap {
  margin: 2.5em 5px 0;

  @media (max-width: 840px) {
    margin: 1.5em 5px 0;
  }

  /*
    🎨 Тёмная секция FAQ — во всю ширину экрана.

    `.wrap` держит боковые поля 5px (страховка от горизонтального скролла),
    но тёмной полосе они не нужны: по краям остались бы белые полоски, и
    секция читалась бы как «карточка с обрезанным фоном». Отрицательные поля
    компенсируют отступ родителя ровно до края viewport. Горизонтальный скролл
    не появляется: глобальный ресет (`* { margin: 0 }`) и `body` без padding,
    поэтому ширина секции = 100vw, а не больше.
  */
  :deep(.faq-block) {
    margin-inline: -5px;
  }
}

/*
  Сноска внутри футера UiCtaSection. Контент слота компилируется в этой
  странице, поэтому scoped-стиль применяется к нему напрямую.
*/
.prices-cta__note {
  margin: 0;
  font-size: 0.85rem;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.55);
  text-align: center;
}
</style>