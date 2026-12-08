<!-- app/components/pages/public/projects/casePage/intro.vue -->
<template>
  <div class="wrap">
    <div class="intro">
      <div class="content">
        <p class="info">
          <span>{{ caseData.title }}</span> - {{ caseData.objectDescription }}
        </p>
        <p class="works">
          {{ caseData.shortObject }}
        </p>
      </div>
      <div class="wrap-items">
        <p class="title-info">Объект</p>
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

.title-info {
  @include case-title-info;
}
</style>
