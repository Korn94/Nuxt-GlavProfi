<!-- app/components/pages/Cabinet/settings/permissions/shared/MatrixLegend.vue -->
<template>
  <div class="matrix-legend">
    <div class="matrix-legend__row">
      <span class="matrix-legend__item">
        <Icon name="mdi:alert-decagram" size="13" class="matrix-legend__icon--critical" />
        критичный раздел — полный отзыв прав отключает пользователей от системы
      </span>
      <span class="matrix-legend__item">
        <Icon name="mdi:lightning-bolt" size="13" class="matrix-legend__icon--special" />
        спец. операции раздела (подсказка — при наведении)
      </span>
      <span class="matrix-legend__item">
        <span class="matrix-legend__dash">—</span>
        действие не поддерживается разделом
      </span>
      <span v-if="mode === 'users'" class="matrix-legend__item">
        ячейка: наследует / разрешено / запрещено (клик — переключить)
      </span>
    </div>
    <details v-if="specialLegend.length > 0" class="matrix-legend__details">
      <summary>Что входит в спец. операции</summary>
      <ul class="matrix-legend__list">
        <li v-for="item in specialLegend" :key="item.slug">
          <span class="matrix-legend__list-label">{{ item.label }}:</span>
          {{ item.hint }}
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { PAGE_CATALOG } from 'shared/constants/permissions'

const props = withDefaults(defineProps<{
  /** Режим матрицы: 'roles' — права ролей, 'users' — индивидуальные права */
  mode?: 'roles' | 'users'
}>(), {
  mode: 'roles'
})

/** Расшифровка спец. операций по разделам (для легенды под матрицей) */
const specialLegend = computed(() =>
  PAGE_CATALOG
    .filter(entry => Boolean(entry.specialHint))
    .map(entry => ({
      slug: entry.slug,
      label: entry.label,
      hint: entry.specialHint as string
    }))
)
</script>

<style lang="scss" scoped>
.matrix-legend {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  padding: 0.75rem;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  min-width: 0;
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);

  &__row {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  &__item {
    display: inline-flex;
    align-items: flex-start;
    gap: 0.3rem;
  }

  &__item svg {
    flex-shrink: 0;
    margin-top: 1px;
  }

  &__dash {
    color: var(--crm-text-disabled);
    font-weight: 600;
  }

  &__details summary {
    cursor: pointer;
    color: var(--crm-text-secondary);
    font-weight: 500;
    user-select: none;
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    margin: 0.375rem 0 0;
    padding: 0 0 0 1rem;

    li {
      line-height: 1.4;
    }
  }

  &__list-label {
    color: var(--crm-text-secondary);
    font-weight: 500;
  }

  &__icon--critical {
    color: var(--crm-warning);
  }

  &__icon--special {
    color: var(--crm-accent);
  }
}
</style>
