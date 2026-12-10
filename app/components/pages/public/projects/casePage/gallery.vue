<template>
  <section class="gallery-section" aria-labelledby="case-gallery-title">
    <div class="gallery-section__container">
      <div class="gallery-section__top">
        <header class="gallery-section__header">
          <h2 id="case-gallery-title" class="gallery-section__title">
            Фото с объекта <span>«До»</span> и <span>«После»</span> ремонта
          </h2>
          <p class="gallery-section__subtitle">
            Нажмите на фото, чтобы открыть его в полном размере.
          </p>
        </header>

        <!-- Сегмент-контрол в стиле брендовых пилюль (как на /projects) -->
        <div class="gallery-tabs" role="tablist" aria-label="Фильтр фотографий">
          <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            class="gallery-tabs__item"
            :class="{ active: activeTab === tab.value }"
            role="tab"
            :aria-selected="activeTab === tab.value"
            @click="setActiveTab(tab.value)"
          >
            <span>{{ tab.label }}</span>
            <span class="gallery-tabs__count">{{ tabCounts[tab.value] }}</span>
          </button>
        </div>
      </div>

      <!-- Сетка: полная ширина, 3 фото в ряд на ПК -->
      <div v-if="filteredImages.length" class="gallery-grid">
        <button
          v-for="(image, index) in filteredImages"
          :key="image.id || `${image.type}-${index}`"
          type="button"
          class="gallery-tile"
          @click="openLightbox(index)"
        >
          <img
            :src="useImageUrl(image.url)"
            :alt="image.alt || `Фото ${image.type === 'before' ? 'до' : 'после'} ремонта`"
            class="gallery-tile__image"
            loading="lazy"
            decoding="async"
          />
          <span class="gallery-tile__badge">{{ image.type === 'before' ? 'До' : 'После' }}</span>
          <span class="gallery-tile__zoom" aria-hidden="true">
            <Icon name="mdi:magnify-plus-outline" size="18" />
          </span>
        </button>
      </div>
      <div v-else class="gallery-empty">Нет изображений для отображения</div>
    </div>

    <Teleport to="body">
      <div
        v-if="lightboxVisible"
        class="lightbox"
        role="dialog"
        aria-modal="true"
        aria-label="Просмотр фотографии"
        @click.self="closeLightbox"
        @touchstart.passive="handleTouchStart"
        @touchend="handleTouchEnd"
      >
        <button type="button" class="lightbox__close" aria-label="Закрыть" @click="closeLightbox">
          <Icon name="mdi:close" size="22" />
        </button>

        <button
          type="button"
          class="lightbox__nav lightbox__nav--prev"
          aria-label="Предыдущее фото"
          :disabled="currentImageIndex === 0"
          @click.stop="prevImage"
        >
          <Icon name="mdi:chevron-left" size="28" />
        </button>

        <figure class="lightbox__figure">
          <img
            :src="useImageUrl(currentImage.url)"
            :alt="currentImage.alt || `Фото ${currentImage.type === 'before' ? 'до' : 'после'} ремонта`"
            class="lightbox__image"
            @click="closeLightbox"
          />
          <figcaption class="lightbox__caption">
            <span>{{ currentImage.type === 'before' ? 'До' : 'После' }}</span>
            <span>{{ currentImageIndex + 1 }} / {{ filteredImages.length }}</span>
          </figcaption>
        </figure>

        <button
          type="button"
          class="lightbox__nav lightbox__nav--next"
          aria-label="Следующее фото"
          :disabled="currentImageIndex === filteredImages.length - 1"
          @click.stop="nextImage"
        >
          <Icon name="mdi:chevron-right" size="28" />
        </button>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  images: {
    type: Array,
    default: () => []
  },
  caseData: {
    type: Object,
    default: null
  }
})

const lightboxVisible = ref(false)
const currentImageIndex = ref(0)
const activeTab = ref('after')

const tabs = [
  { value: 'after', label: 'После' },
  { value: 'before', label: 'До' }
]

/** Все фото «до/после», которые участвуют в галерее (без пар для слайдера) */
const allGalleryImages = computed(() =>
  props.images.filter(img => img.type === 'before' || img.type === 'after')
)

const tabCounts = computed(() => ({
  after: allGalleryImages.value.filter(img => img.type === 'after').length,
  before: allGalleryImages.value.filter(img => img.type === 'before').length
}))

const filteredImages = computed(() => {
  if (activeTab.value === 'before') {
    return allGalleryImages.value.filter(img => img.type === 'before')
  }

  return allGalleryImages.value.filter(img => img.type === 'after')
})

const currentImage = computed(() => {
  return filteredImages.value[currentImageIndex.value] || { url: '', type: '' }
})

const openLightbox = (index) => {
  currentImageIndex.value = index
  lightboxVisible.value = true
}

const closeLightbox = () => {
  lightboxVisible.value = false
}

const prevImage = () => {
  if (currentImageIndex.value > 0) currentImageIndex.value--
}

const nextImage = () => {
  if (currentImageIndex.value < filteredImages.value.length - 1) currentImageIndex.value++
}

const handleKeydown = (e) => {
  if (!lightboxVisible.value) return
  if (e.key === 'Escape') closeLightbox()
  if (e.key === 'ArrowLeft') prevImage()
  if (e.key === 'ArrowRight') nextImage()
}

// Свайп на мобильных: влево — следующее фото, вправо — предыдущее
let touchStartX = 0

const handleTouchStart = (e) => {
  touchStartX = e.changedTouches?.[0]?.clientX ?? 0
}

const handleTouchEnd = (e) => {
  if (!lightboxVisible.value) return

  const endX = e.changedTouches?.[0]?.clientX ?? 0
  const delta = endX - touchStartX
  if (Math.abs(delta) < 50) return

  if (delta > 0) prevImage()
  else nextImage()
}

const setActiveTab = (tab) => {
  if (activeTab.value === tab) return
  activeTab.value = tab
  currentImageIndex.value = 0
}

// Пока открыт лайтбокс — не даём странице скроллиться под ним
watch(lightboxVisible, (visible) => {
  if (typeof document === 'undefined') return
  document.body.style.overflow = visible ? 'hidden' : ''
})

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  if (typeof document !== 'undefined') document.body.style.overflow = ''
})
</script>

<style lang="scss" scoped>
.gallery-section {
  position: relative;
  z-index: 1;
  background: $background-light;
  color: $text-dark;
  padding: 0 0 5px;

  // Сетка фото — на всю ширину экрана, с небольшими зазорами по краям
  &__container {
    width: 100%;
    max-width: none;
    margin: 0;
    padding: 0 5px;

    @media (max-width: 768px) {
      padding: 0 4px;
    }
  }

  // Заголовок и контрол — тёмная плашка на всю ширину, сетка ниже остаётся белой
  &__top {
    margin: 0 -5px 5px;
    padding: clamp(3.5rem, 8vw, 7rem) clamp(1rem, 5vw, 5rem) clamp(1.5rem, 3vw, 2.5rem);
    background: $background-dark;
    color: $text-light;
    text-align: center;

    @media (max-width: 768px) {
      margin: 0 -4px 5px;
      padding: clamp(2.5rem, 9vw, 4rem) clamp(1rem, 5vw, 2rem) 1.5rem;
    }
  }

  &__header {
    max-width: 900px;
    margin: 0 auto 1rem;
  }

  &__title {
    font-family: 'Rubik', sans-serif;
    font-size: clamp(1.5rem, 3.2vw, 2.2rem);
    font-weight: 700;
    line-height: 1.25;
    margin: 0 0 0.6rem;
    color: $text-light;

    span {
      color: $blue-light;
    }
  }

  &__subtitle {
    margin: 0;
    font-size: 0.95rem;
    line-height: 1.6;
    color: rgba($text-light, 0.6);
  }
}

.gallery-tabs {
  display: inline-flex;
  gap: 0.35rem;
  padding: 0.3rem;
  margin-bottom: 0;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 50px;

  &__item {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.5rem 1.1rem;
    border: 0;
    border-radius: 50px;
    background: transparent;
    color: rgba($text-light, 0.75);
    font-family: 'Rubik', sans-serif;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.25s ease;

    &:hover {
      color: $text-light;
    }

    &:focus-visible {
      outline: 2px solid $blue;
      outline-offset: 2px;
    }

    &.active {
      background: $blue-gradient;
      color: $background-dark;
      box-shadow: 0 4px 14px rgba(0, 195, 245, 0.3);
    }
  }

  &__count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.35rem;
    padding: 0.1rem 0.4rem;
    border-radius: 50px;
    background: rgba(255, 255, 255, 0.12);
    color: inherit;
    font-size: 0.72rem;
    font-weight: 600;
  }

  &__item.active &__count {
    background: rgba(24, 25, 27, 0.18);
  }
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;

  @media (max-width: 992px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.gallery-tile {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 4px;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  background: $background-gray;
  cursor: zoom-in;

  &:focus-visible {
    outline: 2px solid $blue;
    outline-offset: 2px;
  }

  &__image {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.5s ease, filter 0.3s ease;
  }

  &:hover &__image {
    transform: scale(1.04);
    filter: brightness(1.05);
  }

  &__badge {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    padding: 0.2rem 0.55rem;
    border-radius: 50px;
    background: rgba(0, 0, 0, 0.55);
    border: 1px solid rgba(255, 255, 255, 0.18);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    color: #fff;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  &__zoom {
    position: absolute;
    right: 0.75rem;
    bottom: 0.75rem;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(255, 255, 255, 0.18);
    color: #fff;
    opacity: 0;
    transform: translateY(4px);
    transition: opacity 0.25s ease, transform 0.25s ease;
  }

  &:hover &__zoom,
  &:focus-visible &__zoom {
    opacity: 1;
    transform: none;
  }
}

.gallery-empty {
  padding: 3rem 1rem;
  margin: 0 1rem;
  text-align: center;
  color: $text-gray;
  background: #f7f8f9;
  border: 1px dashed #dde1e5;
  border-radius: 12px;
}

.lightbox {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  background: rgba(8, 9, 11, 0.92);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);

  &__figure {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    margin: 0;
    max-width: min(1200px, 100%);
    max-height: 100%;
  }

  &__image {
    max-width: 100%;
    max-height: calc(100vh - 10rem);
    border-radius: 8px;
    object-fit: contain;
    cursor: zoom-out;
  }

  &__caption {
    display: flex;
    gap: 1rem;
    font-size: 0.85rem;
    color: rgba(255, 255, 255, 0.75);
  }

  &__nav,
  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(24, 25, 27, 0.65);
    color: #fff;
    cursor: pointer;
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    transition: background 0.2s ease, border-color 0.2s ease;

    &:hover:not(:disabled) {
      background: rgba(0, 195, 245, 0.25);
      border-color: $blue;
    }

    &:focus-visible {
      outline: 2px solid $blue-light;
      outline-offset: 2px;
    }
  }

  &__nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 48px;
    height: 48px;
    border-radius: 50%;

    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    &--prev {
      left: 1.5rem;
    }

    &--next {
      right: 1.5rem;
    }
  }

  &__close {
    position: absolute;
    top: 1.25rem;
    right: 1.25rem;
    width: 42px;
    height: 42px;
    border-radius: 50%;
  }

  @media (max-width: 768px) {
    padding: 1rem;

    &__nav {
      width: 40px;
      height: 40px;

      &--prev {
        left: 0.5rem;
      }

      &--next {
        right: 0.5rem;
      }
    }

    &__close {
      top: 0.75rem;
      right: 0.75rem;
      width: 38px;
      height: 38px;
    }

    &__image {
      max-height: calc(100vh - 8rem);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .gallery-tile__image,
  .gallery-tile__zoom {
    transition: none;
  }

  .gallery-tile:hover .gallery-tile__image {
    transform: none;
  }
}
</style>