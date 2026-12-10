<!-- app/components/pages/public/projects/casePage/types.vue -->
<template>
  <div class="wrap">
    <div class="types">
      <div class="content-revers">
        <p class="works">
          {{ caseData.shortDescription }}
        </p>
        <p class="info">
          <span>Задача</span> — {{ caseData.fullDescription }}
        </p>
      </div>

      <div class="works-block">
        <p class="title-info">Работы</p>
        <div class="works-content">
          <!-- Динамические работы -->
          <div class="wrap-items">
            <div v-for="(work, index) in displayedWorks" :key="index" class="items">
              <p class="value">{{ work.value }}</p>
              <div class="divider"></div>
              <p class="work">{{ work.workType }}</p>
            </div>
          </div>

          <p class="info info--note">
            Основные работы, которые были выполнены нами на объекте.
            <span>Указаны не все виды работ.</span>
          </p>
        </div>
      </div>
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

    // Полное описание задачи: переносы строк из БД рендерим как абзацы
    .content-revers .info {
      color: rgba($text-light, 0.82);
      text-align: left;
      white-space: pre-line;
      font-size: clamp(1rem, 1.5vw, 1.2rem);
      line-height: 1.75;
      max-width: none;

      span {
        display: inline-block;
        margin-right: 0.35rem;
        color: $blue;
        font-size: 0.8em;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }
    }

    .content-revers .works {
      color: rgba($text-light, 0.7);
      font-weight: 400;
      line-height: 1.7;
    }

    .works-block {
      display: grid;
      grid-template-columns: 2.25rem minmax(0, 1fr);
      grid-template-areas: 'label content';
      gap: clamp(1.5rem, 2.5vw, 2rem);
      align-items: stretch;
      margin-bottom: clamp(1.5rem, 3vw, 2.5rem);
    }

    .title-info {
      @include case-vertical-label;
      grid-area: label;
    }

    .works-content {
      grid-area: content;
      justify-self: end;
      width: min(100%, 80%);
      display: flex;
      flex-direction: column;
      gap: clamp(1rem, 2vw, 1.5rem);
    }

    .wrap-items {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 0.85rem;
      margin: 0;
      padding: 0;
      align-items: stretch;

      .items {
        display: flex;
        flex-direction: column;
        min-width: 0;
        max-width: none;
        padding: 1.25rem 1rem;
        background: $background-dark;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
        text-align: left;
        filter: none;
        transition: border-color 0.3s ease, transform 0.3s ease;

        &:hover {
          border-color: rgba(0, 195, 245, 0.35);
          transform: translateY(-2px);
        }

        .value {
          margin-bottom: 0.4em;
          font-size: clamp(1.1rem, 1.7vw, 1.35rem);
          font-weight: 700;
          color: $blue;
        }

        .divider {
          width: 32px;
          height: 2px;
          margin: 0.5em 0;
          background: rgba(0, 195, 245, 0.3);
        }

        .work {
          font-size: 0.85rem;
          font-weight: 500;
          line-height: 1.4;
          color: rgba($text-light, 0.8);
        }
      }
    }

    .info--note {
      margin: 0;
      color: rgba($text-light, 0.55);
      text-align: right;
      font-size: 0.9rem;

      span {
        color: rgba($text-light, 0.75);
      }
    }

    @media (max-width: 1200px) {
      .works-content {
        width: min(100%, 90%);
      }
    }

    @media (max-width: 768px) {
      .works-block {
        grid-template-columns: 1fr;
        grid-template-areas:
          'label'
          'content';
        gap: 0.75rem;
      }

      .works-content {
        width: 100%;
      }
    }

    @media (max-width: 480px) {
      .wrap-items {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.6rem;

        .items {
          padding: 1rem 0.85rem;
        }
      }
    }
  }
}
</style>
