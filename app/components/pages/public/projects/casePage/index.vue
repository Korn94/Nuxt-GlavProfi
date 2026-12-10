<!-- app/components/pages/public/projects/casePage/index.vue -->
<template>
  <div class="portfolio-case-page">
    <!-- Параллакс фон -->
    <div 
      ref="parallaxRef" 
      class="parallax-background"
      :style="{ backgroundImage: `url(${mainImageUrl})` }"
    ></div>

    <!-- Хедер кейса -->
    <PagesPublicProjectsCasePageHeader :case-data="caseData" />

    <!-- Объект: описание и ключевые параметры -->
    <PagesPublicProjectsCasePageIntro :case-data="caseData" />

    <!-- Сравнение до/после -->
    <div v-if="groupedImages.length > 0" class="comparison-section">
      <PagesPublicProjectsCasePageBeforeAfter :image-pairs="imagePairs" />
    </div>

    <!-- Задача и работы -->
    <PagesPublicProjectsCasePageTypes :case-data="caseData" :works="works" />

    <!-- Результаты -->
    <PagesPublicProjectsCasePageResults :case-data="caseData" />

    <!-- Галерея -->
    <PagesPublicProjectsCasePageGallery
      v-if="galleryImages.length > 0"
      :images="galleryImages" 
      :case-data="caseData" 
    />

    <!-- Навигация по кейсам: prev / все проекты / next -->
    <nav
      v-if="neighbors.prev || neighbors.next"
      class="case-nav"
      aria-label="Навигация по кейсам"
    >
      <div class="case-nav__inner">
        <NuxtLink
          v-if="neighbors.prev"
          :to="`/projects/${neighbors.prev.slug}`"
          class="case-nav__link case-nav__link--prev"
        >
          <Icon name="mdi:arrow-left" size="18" class="case-nav__arrow" />
          <span v-if="neighbors.prev.previewImage" class="case-nav__thumb">
            <img
              :src="useImageUrl(neighbors.prev.previewImage)"
              :alt="neighbors.prev.title"
              loading="lazy"
              decoding="async"
            />
          </span>
          <span class="case-nav__text">
            <span class="case-nav__label">Предыдущий объект</span>
            <span class="case-nav__title">{{ neighbors.prev.title }}</span>
          </span>
        </NuxtLink>
        <span v-else class="case-nav__spacer" aria-hidden="true" />

        <NuxtLink to="/projects" class="case-nav__all">
          <Icon name="mdi:view-grid-outline" size="16" />
          <span>Все проекты</span>
        </NuxtLink>

        <NuxtLink
          v-if="neighbors.next"
          :to="`/projects/${neighbors.next.slug}`"
          class="case-nav__link case-nav__link--next"
        >
          <span class="case-nav__text">
            <span class="case-nav__label">Следующий объект</span>
            <span class="case-nav__title">{{ neighbors.next.title }}</span>
          </span>
          <span v-if="neighbors.next.previewImage" class="case-nav__thumb">
            <img
              :src="useImageUrl(neighbors.next.previewImage)"
              :alt="neighbors.next.title"
              loading="lazy"
              decoding="async"
            />
          </span>
          <Icon name="mdi:arrow-right" size="18" class="case-nav__arrow" />
        </NuxtLink>
        <span v-else class="case-nav__spacer" aria-hidden="true" />
      </div>
    </nav>

    <!-- Похожие кейсы: не даём странице быть тупиком + перелинковка для SEO -->
    <PagesPublicRemontPomescheniyPageTypesUiProjectsShowcase
      v-if="related.length"
      title="Другие объекты <span>в этой категории</span>"
      :projects="related"
      all-projects-link="/projects"
    />

    <!-- Финальный CTA -->
    <UiCtaSection
      layout="center"
      background="light"
      compact-top
      badge="Гарантия 3 года · Смета в договоре"
      subtitle="Рассчитаем стоимость ремонта вашего помещения и покажем смету по этапам. Выезд замерщика по Рязани — бесплатно."
      button-text="Рассчитать похожий ремонт"
      @primary-action="openModal"
    >
      <template #title>
        Хотите <span class="accent">такой же результат</span>?
      </template>

      <template #footer>
        <p class="case-cta__note">
          Отвечаем в течение рабочего дня. Работаем по Рязани и области.
        </p>
      </template>
    </UiCtaSection>

    <Teleport to="body">
      <UiFormsContactForm
        v-if="showModal"
        :source="formSource"
        @close="closeModal"
        @formSubmitted="handleFormSubmitted"
      />
    </Teleport>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { trackCtaClick } from '~/composables/visitor/trackerCta'

// Получаем данные через props
const props = defineProps({
  caseData: {
    type: Object,
    required: true
  },
  images: {
    type: Array,
    default: () => []
  },
  works: {
    type: Array,
    default: () => []
  },
  /** Похожие кейсы из той же категории (SSR-загрузка в pages/projects/[slug]) */
  related: {
    type: Array,
    default: () => []
  },
  /** Соседи по портфолио: { prev, next } — ссылки «предыдущий/следующий объект» */
  neighbors: {
    type: Object,
    default: () => ({ prev: null, next: null })
  }
})

// Вычисляемые свойства
const mainImageUrl = computed(() => {
  const mainImage = props.images.find(img => img.type === 'main')
  const url = mainImage?.url || '/main/projects.webp'
  
  // 🔥 Если это путь из БД — обрабатываем через useImageUrl
  return url.startsWith('/uploads/') ? useImageUrl(url) : url
})

// Группировка изображений "до/после"
const groupedImages = computed(() => {
  const groups = {}

  props.images
    .filter(img =>
      (img.type === 'before' || img.type === 'after') && img.pairGroup != null
    )
    .forEach(img => {
      const groupKey = img.pairGroup
      if (!groups[groupKey]) {
        groups[groupKey] = { before: null, after: null }
      }
      groups[groupKey][img.type] = img
    })

  return Object.values(groups).filter(g => g.before && g.after)
})

// Правильная структура для передачи в компонент сравнения
const imagePairs = computed(() => {
  return groupedImages.value.map(g => ({
    before: g.before.url,  // ✅ Сырой путь из БД: "/uploads/..."
    after: g.after.url,
    beforeAlt: g.before.alt,
    afterAlt: g.after.alt
  }))
})

const galleryImages = computed(() => {
  return props.images.filter(img =>
    (img.type === 'before' || img.type === 'after') && img.pairGroup == null
  )
})

// === Модалка заявки (CTA в конце страницы) ===
const showModal = ref(false)

const formSource = computed(
  () => `Кейс «${props.caseData.title}» — заявка на похожий ремонт`
)

const openModal = () => {
  // 📊 CTA → модальная форма заявки
  trackCtaClick('Кейс — Рассчитать похожий ремонт', {
    target: props.caseData.slug || props.caseData.title
  })
  showModal.value = true
}

const closeModal = () => { showModal.value = false }
const handleFormSubmitted = () => { closeModal() }

// Параллакс-эффект
const parallaxRef = ref(null)
let ticking = false

/**
 * Параллакс включаем только на десктопе и без prefers-reduced-motion:
 * на мобильных transform на каждый скролл даёт лишнюю работу и дёргает фон.
 */
const canParallax = () => {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(min-width: 769px) and (prefers-reduced-motion: no-preference)').matches
}

const handleScroll = () => {
  if (!canParallax()) {
    if (parallaxRef.value) parallaxRef.value.style.transform = ''
    return
  }

  if (!ticking) {
    window.requestAnimationFrame(() => {
      if (parallaxRef.value) {
        const scrollY = window.scrollY || window.pageYOffset
        parallaxRef.value.style.transform = `translateY(${scrollY * -0.3}px)`
      }
      ticking = false
    })
    ticking = true
  }
}

onMounted(() => {
  window.scrollTo(0, 0)
  window.addEventListener('scroll', handleScroll, { passive: true })
  window.addEventListener('resize', handleScroll, { passive: true })
  handleScroll()
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
  window.removeEventListener('resize', handleScroll)
})
</script>

<style lang="scss" scoped>
.portfolio-case-page {
  position: relative;
  min-height: 100vh;
  overflow-x: hidden;

  .parallax-background {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 120vh;
    background-size: cover;
    background-position: center;
    z-index: 0;
    transform: translateY(0);
    transition: transform 0.1s ease-out;
    filter: contrast(1.2) brightness(1.2);

    @media (max-width: 768px) {
      height: 110vh;
    }
  }

  // Сравнение до/после: светлая секция между тёмными блоками кейса
  .comparison-section {
    position: relative;
    z-index: 1;
    background: $background-light;
    padding: 5px;
  }
}

// === Prev / Next по кейсам ===
.case-nav {
  position: relative;
  z-index: 2;
  background: $background-dark;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);

  &__inner {
    max-width: 1200px;
    margin: 0 auto;
    padding: 1.25rem 1rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 1rem;
  }

  &__link {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
    color: rgba($text-light, 0.82);
    text-decoration: none;
    transition: color 0.2s ease;

    &:hover {
      color: $blue-light;
    }

    &:focus-visible {
      outline: 2px solid $blue;
      outline-offset: 4px;
      border-radius: 6px;
    }

    &--next {
      justify-self: end;
      text-align: right;
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
  }

  &__label {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: rgba($text-light, 0.45);
  }

  &__title {
    font-size: 0.95rem;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 32ch;
  }

  &__arrow {
    flex-shrink: 0;
  }

  &__thumb {
    flex-shrink: 0;
    width: 84px;
    height: 56px;
    overflow: hidden;
    border-radius: 8px;
    background: $background-gray;
    border: 1px solid rgba(255, 255, 255, 0.08);

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.3s ease;
    }
  }

  &__link:hover &__thumb img {
    transform: scale(1.05);
  }

  &__all {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.5rem 1.1rem;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 50px;
    color: rgba($text-light, 0.85);
    font-size: 0.85rem;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition: all 0.25s ease;

    &:hover {
      border-color: $blue;
      color: $blue-light;
      background: rgba(0, 195, 245, 0.08);
    }

    &:focus-visible {
      outline: 2px solid $blue;
      outline-offset: 2px;
    }
  }

  &__spacer {
    display: block;

    @media (max-width: 768px) {
      display: none;
    }
  }

  @media (max-width: 768px) {
    &__inner {
      grid-template-columns: 1fr;
      gap: 0.75rem;
      padding: 1rem;
    }

    &__link {
      justify-content: flex-start;
    }

    &__link--next {
      justify-self: stretch;
      justify-content: flex-end;
    }

    &__all {
      justify-self: center;
    }

    &__thumb {
      width: 64px;
      height: 44px;
    }

    &__title {
      max-width: none;
      white-space: normal;
      font-size: 0.88rem;
    }
  }
}

.case-cta__note {
  margin: 0;
  color: rgba($text-light, 0.7);
}
</style>