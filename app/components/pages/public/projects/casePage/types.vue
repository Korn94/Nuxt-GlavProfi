<!-- app/components/pages/public/projects/casePage/types.vue -->
<template>
  <div class="wrap">
    <div class="types">
      <div class="content-revers">
        <p class="works">
          {{ caseData.shortDescription }}
        </p>
        <p class="info">
          <span>Задача</span> - {{ caseData.fullDescription }}
        </p>
      </div>
      <p class="title-info display-mob">Работы</p>
      <div class="wrap-items">
        <p class="title-info display-pk">Работы</p>
        <!-- Динамические работы -->
        <div v-for="(work, index) in displayedWorks" :key="index" class="items">
          <p class="value">{{ work.value }}</p>
          <div class="divider"></div>
          <p class="work">{{ work.workType }}</p>
        </div>
      </div>
      <p class="info">Основные работы, которые были выполнены нами на объекте. <span>Указаны не все виды работ.</span></p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  caseData: {
    type: Object,
    required: true
  },
  works: {
    type: Array,
    default: () => []
  }
})

// Ограничиваем вывод до 6 работ
const displayedWorks = computed(() => {
  return props.works
})
</script>

<style lang="scss" scoped>
@use './case-page.shared.scss' as *;

.wrap {
  .types {
    background: $background-gray;
    @include case-section;

    @media (min-width: 769px) {
      .display-mob {
        display: none;
      }
    }

    .info {
      color: $text-gray;
      text-align: end;
    }

    .wrap-items {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 5em;
      margin-bottom: 2em;
      align-items: stretch;

      @media (max-width: 768px) {
        flex-direction: row;
        gap: 1em;
        flex-wrap: nowrap;
        overflow-x: auto;
        padding-bottom: 1em;
        justify-content: flex-start;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: thin;
        scrollbar-color: $blue20 transparent;
        padding: 2em;
        margin-bottom: unset;

        /* Скрываем полосу прокрутки (опционально) */
        -webkit-overflow-scrolling: touch;
        scrollbar-width: thin;
        scrollbar-color: $blue20 transparent;

        .display-pk {
          display: none;
        }

        .title-info {
          margin-bottom: 2em;
          flex: none;
          white-space: nowrap;
        }
      }

      .items {
        flex: none;
        min-width: 180px;
        max-width: 200px;
        text-align: center;
        border-radius: 12px;
        flex: 1;
        padding: 2em 1em;
        background-color: $background-gray;
        filter: drop-shadow(0 0 20px $blue20);
        display: flex;
        flex-direction: column;
        // justify-content: center;

        .title {
          font-size: 1.2em;
          color: $blue;
        }

        .work {
          font-size: .8em;
          font-weight: 500;
        }
      }
    }
  }
}

.title-info {
  @include case-title-info;
}
</style>
