<!-- app/components/pages/public/projects/casePage/intro.vue -->
<template>
  <div class="wrap">
    <div class="intro">
      <div class="content">
        <p class="info">
          <span>{{ caseData.title }}</span> — {{ caseData.objectDescription }}
        </p>
        <p class="works">
          {{ caseData.shortObject }}
        </p>
      </div>
      <div class="metrics-block">
        <p class="title-info">Объект</p>
        <div class="wrap-items">
          <div class="items">
            <p class="title">{{ caseData.space }} м²</p>
            <p class="text">Площадь</p>
          </div>
          <div class="items">
            <p class="title">{{ caseData.duration }}</p>
            <p class="text">Срок работ</p>
          </div>
          <div class="items">
            <p class="title">{{ caseData.people }}</p>
            <p class="text">Работали на объекте</p>
          </div>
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
  .intro {
    background: $background-dark;
    @include case-section;
  }
}

// Вертикальная подпись + метрики объекта (без карточек — как было изначально)
.wrap .intro {
  .metrics-block {
    display: grid;
    grid-template-columns: 2.25rem minmax(0, 1fr);
    grid-template-areas: 'label content';
    gap: clamp(1.5rem, 2.5vw, 2rem);
    align-items: stretch;
  }

  .title-info {
    @include case-vertical-label;
    grid-area: label;
  }

  .wrap-items {
    grid-area: content;
    justify-self: end;
    width: min(100%, 80%);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
    gap: clamp(0.75rem, 2vw, 1rem);
    margin: 0;
    padding: 0;
  }

  @media (max-width: 1200px) {
    .wrap-items {
      width: min(100%, 90%);
    }
  }

  @media (max-width: 992px) {
    .wrap-items {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 768px) {
    .metrics-block {
      grid-template-columns: 1fr;
      grid-template-areas:
        'label'
        'content';
      gap: 0.75rem;
    }

    .wrap-items {
      width: 100%;
      grid-template-columns: 1fr;
      gap: 0.75rem;
    }
  }
}
</style>
