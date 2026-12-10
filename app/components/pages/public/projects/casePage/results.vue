<template>
  <div class="wrap">
    <div class="result">
      <div class="result__layout">
        <p class="result__label">Результат</p>
        <div class="result__card">
          <p class="result__text">
            {{ caseData.result || 'Объект сдан в срок. Полгода — и фитнес центр уже принимает посетителей.' }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  caseData: {
    type: Object,
    required: true
  }
})
</script>

<style lang="scss" scoped>
@use './case-page.shared.scss' as *;

.wrap {
  .result {
    background: #fff;
    position: relative;
    z-index: 1;
    padding: clamp(3.5rem, 8vw, 7rem) clamp(1rem, 5vw, 5rem);
    width: 100%;

    @media (max-width: 768px) {
      padding: clamp(2.5rem, 8vw, 4rem) clamp(1rem, 5vw, 2rem);
    }

    &__layout {
      display: grid;
      grid-template-columns: 2.25rem minmax(0, 1fr);
      grid-template-areas: 'label content';
      gap: clamp(1.5rem, 2.5vw, 2rem);
      align-items: stretch;
    }

    &__label {
      @include case-vertical-label($text-gray);
      grid-area: label;
    }

    &__card {
      grid-area: content;
      justify-self: end;
      width: min(100%, 80%);
      padding: clamp(1.5rem, 4vw, 3rem);
      background: $color-light;
      border: 1px solid #e6e8ec;
      border-radius: 16px;
      box-shadow: 0 12px 32px rgba(24, 25, 27, 0.06);
    }

    &__text {
      margin: 0;
      max-width: none;
      color: $text-dark;
      font-size: clamp(1.05rem, 1.7vw, 1.4rem);
      font-weight: 500;
      line-height: 1.7;
    }

    @media (max-width: 1200px) {
      &__card {
        width: min(100%, 90%);
      }
    }

    @media (max-width: 768px) {
      &__layout {
        grid-template-columns: 1fr;
        grid-template-areas:
          'label'
          'content';
        gap: 0.75rem;
      }

      &__card {
        width: 100%;
        border-radius: 12px;
      }
    }
  }
}
</style>