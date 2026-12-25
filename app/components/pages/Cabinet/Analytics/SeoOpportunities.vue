<!-- app/components/pages/Cabinet/Analytics/SeoOpportunities.vue -->
<!--
  «Возможности улучшения» сквозной аналитики: низкий CTR, каннибализация,
  слабое поведение на странице, отсутствие обращений, просадка кликов.
  Клик по строке открывает аналитику страницы (если она есть).
-->
<template>
  <div class="opps">
    <div class="opps__head">
      <div class="opps__title">
        <Icon name="mdi:lightbulb-on-outline" size="14" />
        Возможности улучшения
        <span v-if="props.data" class="opps__chip">{{ filtered.length }}</span>
      </div>
      <div class="opps__tabs">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="opps__tab"
          :class="{ 'opps__tab--active': kindFilter === tab.key }"
          @click="kindFilter = tab.key"
        >
          {{ tab.label }}<span class="opps__tab-count">{{ tab.total }}</span>
        </button>
      </div>
    </div>

    <div v-if="loadingPlaceholder" class="opps__empty">Загрузка…</div>
    <div v-else-if="!filtered.length" class="opps__empty">
      Явных точек роста за период не найдено (порог: показов ≥ {{ thresholds.minImpressions }},
      кликов ≥ {{ thresholds.minClicks }}, орг. визитов ≥ {{ thresholds.minOrganicVisits }})
    </div>
    <div v-else class="opps__list">
      <div
        v-for="(row, index) in filtered"
        :key="`${row.kind}-${index}`"
        class="opps__item"
        :class="{ 'opps__item--link': Boolean(row.path) }"
        :tabindex="row.path ? 0 : undefined"
        @click="row.path && emit('open', row.path)"
        @keydown.enter="row.path && emit('open', row.path)"
      >
        <span class="opps__kind" :class="`opps__kind--${KIND_META[row.kind].tone}`">
          {{ KIND_META[row.kind].label }}
        </span>
        <div class="opps__body">
          <div class="opps__target">{{ target(row) }}</div>
          <div class="opps__metric">{{ metric(row) }}</div>
          <div class="opps__hint">{{ KIND_META[row.kind].hint }}</div>
        </div>
        <Icon v-if="row.path" name="mdi:chevron-right" size="14" class="opps__arrow" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type {
  AnalyticsOpportunitiesResponse,
  AnalyticsOpportunity,
  AnalyticsOpportunityKind,
} from 'shared/types/analytics'
import { useOnlineFormatters } from '../Online/composables/useOnlineFormatters'

const props = defineProps<{
  data: AnalyticsOpportunitiesResponse | null
  loading: boolean
}>()

const emit = defineEmits<{ open: [path: string] }>()

const { formatNumber } = useOnlineFormatters()

/** Подписи/тона/подсказки по видам «возможностей» */
const KIND_META: Record<AnalyticsOpportunityKind, { label: string; tone: string; hint: string }> = {
  low_ctr: {
    label: 'низкий CTR',
    tone: 'warn',
    hint: 'Запрос с большим спросом показывается, но редко кликается — переписать title и сниппет.'
  },
  cannibalization: {
    label: 'каннибализация',
    tone: 'danger',
    hint: 'Один запрос ведёт на несколько страниц — страницы конкурируют. Склеить/развести контент или поставить каноническую.'
  },
  weak_behavior: {
    label: 'слабое поведение',
    tone: 'info',
    hint: 'Клики из поиска есть, но на странице не задерживаются — проверить соответствие интенту и первый экран.'
  },
  no_conversion: {
    label: 'нет обращений',
    tone: 'danger',
    hint: 'Органика приводит визиты, но контактных действий нет — усилить CTA/формы и путь к обращению.'
  },
  traffic_drop: {
    label: 'просадка кликов',
    tone: 'warn',
    hint: 'Клики упали к прошлой неделе — проверить позиции, вылет из индекса и правки на странице.'
  }
}

type FilterKey = 'all' | AnalyticsOpportunityKind
const kindFilter = ref<FilterKey>('all')

const thresholds = computed(() => props.data?.thresholds || {
  minImpressions: 0, minClicks: 0, minOrganicVisits: 0
})

const loadingPlaceholder = computed(() => props.loading && !props.data)

const tabs = computed<Array<{ key: FilterKey; label: string; total: number }>>(() => {
  const rows = props.data?.rows || []
  const counts = new Map<AnalyticsOpportunityKind, number>()
  for (const row of rows) counts.set(row.kind, (counts.get(row.kind) || 0) + 1)

  const items: Array<{ key: FilterKey; label: string; total: number }> = [
    { key: 'all', label: 'Все', total: rows.length }
  ]
  for (const kind of Object.keys(KIND_META) as AnalyticsOpportunityKind[]) {
    const total = counts.get(kind) || 0
    if (total) items.push({ key: kind, label: KIND_META[kind].label, total })
  }
  return items
})

const filtered = computed<AnalyticsOpportunity[]>(() => {
  const rows = props.data?.rows || []
  if (kindFilter.value === 'all') return rows
  return rows.filter(row => row.kind === kindFilter.value)
})

/** Цель: запрос (и страница, если есть) либо просто путь страницы */
function target(row: AnalyticsOpportunity): string {
  if (row.query && row.path) return `«${row.query}» → ${row.path}`
  if (row.query) return `«${row.query}»`
  return row.path || '—'
}

/** Ключевая метрика-триггер по виду возможности */
function metric(row: AnalyticsOpportunity): string {
  switch (row.kind) {
    case 'low_ctr':
      return `${formatNumber(row.impressions)} показов · CTR ${row.ctr}% при позиции ${row.position} (ориентир ${row.expectedCtr}%)`
    case 'cannibalization':
      return `${formatNumber(row.impressions)} показов · страниц: ${row.pages} · средняя позиция ${row.position}`
    case 'weak_behavior':
      return `кликов ${formatNumber(row.clicks)} · отказы ${row.bounceRate}% · скролл ${row.avgScroll}%`
    case 'no_conversion':
      return `${formatNumber(row.organicVisits)} орг. визитов · обращений: 0 · отказы ${row.bounceRate}%`
    case 'traffic_drop':
      return `клики ${formatNumber(row.prevClicks)} → ${formatNumber(row.clicks)} (неделя к неделе)`
    default:
      return ''
  }
}
</script>

<style lang="scss" scoped>
.opps {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  padding: 12px 14px;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__chip {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    background: var(--crm-bg-overlay);
    border-radius: 10px;
    padding: 1px 7px;
  }

  &__tabs {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__tab {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 12px;
    border: 1px solid var(--crm-border);
    background: transparent;
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-xs);
    cursor: pointer;
    transition: var(--crm-transition);

    &--active {
      border-color: var(--crm-accent);
      color: var(--crm-accent);
      background: var(--crm-accent-dim);
    }
  }

  &__tab-count {
    color: var(--crm-text-muted);
    font-variant-numeric: tabular-nums;
  }

  &__empty {
    padding: 14px 4px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
    line-height: 1.5;
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__item {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 9px 10px;
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    background: var(--crm-bg-elevated);

    &--link {
      cursor: pointer;

      &:hover {
        border-color: var(--crm-accent);
      }
    }
  }

  &__kind {
    flex: 0 0 auto;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 2px 7px;
    border-radius: 10px;
    border: 1px solid;

    &--warn {
      color: var(--crm-warning);
      border-color: var(--crm-warning);
      background: var(--crm-warning-dim);
    }

    &--danger {
      color: var(--crm-danger);
      border-color: var(--crm-danger);
      background: var(--crm-danger-dim);
    }

    &--info {
      color: var(--crm-info);
      border-color: var(--crm-info);
      background: var(--crm-info-dim);
    }
  }

  &__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__target {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
    word-break: break-word;
  }

  &__metric {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  &__hint {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    line-height: 1.45;
  }

  &__arrow {
    flex: 0 0 auto;
    color: var(--crm-text-muted);
    margin-top: 2px;
  }
}
</style>
