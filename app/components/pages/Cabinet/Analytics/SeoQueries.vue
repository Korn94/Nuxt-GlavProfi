<!-- app/components/pages/Cabinet/Analytics/SeoQueries.vue -->
<!--
  Вкладка «Запросы»: поисковые запросы по всему сайту (Яндекс.Вебмастер),
  каннибализация (один запрос — несколько страниц) и топ-страницы по запросу.
  Данные: GET /api/search-analytics/queries?days=…
-->
<template>
  <div class="queries">
    <div class="queries__toolbar">
      <div class="queries__periods">
        <button
          v-for="option in SEO_PERIOD_OPTIONS"
          :key="option"
          type="button"
          class="queries__period"
          :class="{ 'queries__period--active': days === option }"
          @click="emit('update:days', option)"
        >
          {{ option }} дн.
        </button>
      </div>
      <span v-if="data" class="queries__caption">
        Данные Яндекса: {{ formatDate(data.lastYandexDate) }} · окно {{ data.windowDays }} дн.
      </span>
      <button class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="loading" @click="emit('refresh')">
        <Icon name="mdi:refresh" size="14" :class="{ spin: loading }" />
        Обновить
      </button>
    </div>

    <div v-if="error" class="notice notice--err">
      <Icon name="mdi:alert-circle-outline" size="18" />
      <div>{{ error }}</div>
    </div>

    <div v-if="loading && !data" class="queries__state">Загрузка поисковых запросов…</div>

    <template v-else-if="data">
      <div class="queries__kpis">
        <div class="queries__kpi">
          <div class="queries__kpi-label">Запросов</div>
          <div class="queries__kpi-value">{{ fmt(data.totals.queries) }}</div>
        </div>
        <div class="queries__kpi">
          <div class="queries__kpi-label">Клики</div>
          <div class="queries__kpi-value">{{ fmt(data.totals.clicks) }}</div>
        </div>
        <div class="queries__kpi">
          <div class="queries__kpi-label">Показы</div>
          <div class="queries__kpi-value">{{ fmt(data.totals.impressions) }}</div>
        </div>
        <div class="queries__kpi">
          <div class="queries__kpi-label">CTR</div>
          <div class="queries__kpi-value">{{ data.totals.ctr }}%</div>
        </div>
        <div class="queries__kpi">
          <div class="queries__kpi-label">Ср. позиция</div>
          <div class="queries__kpi-value">{{ data.totals.position }}</div>
        </div>
        <div class="queries__kpi">
          <div class="queries__kpi-label">Каннибализация</div>
          <div class="queries__kpi-value">{{ fmt(data.totals.cannibalized) }}</div>
        </div>
      </div>

      <div class="queries__card">
        <div class="queries__table-toolbar">
          <input v-model="search" class="queries__search" type="search" placeholder="Поиск по запросу…">
          <label class="queries__check">
            <input v-model="onlyCannibalized" type="checkbox">
            Только каннибализация
          </label>
          <span class="queries__count">{{ visibleRows.length }} из {{ data.rows.length }}</span>
        </div>
        <div v-if="!visibleRows.length" class="queries__empty">Ничего не найдено</div>
        <div v-else class="queries__table-wrap">
          <table class="queries__table">
            <thead>
              <tr>
                <th>Запрос</th>
                <th class="num sortable" @click="sortBy('clicks')">Клики{{ arrow('clicks') }}</th>
                <th class="num sortable" @click="sortBy('impressions')">Показы{{ arrow('impressions') }}</th>
                <th class="num sortable" @click="sortBy('ctr')">CTR{{ arrow('ctr') }}</th>
                <th class="num sortable" @click="sortBy('position')">Поз.{{ arrow('position') }}</th>
                <th class="num sortable" @click="sortBy('days')">Дней{{ arrow('days') }}</th>
                <th class="num sortable" @click="sortBy('pages')">Страниц{{ arrow('pages') }}</th>
                <th>Где показывается</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in visibleRows" :key="row.query">
                <td class="query">
                  {{ row.query }}
                  <span
                    v-if="row.cannibalized"
                    class="tag tag--warn"
                    :title="`Запрос ведёт на ${row.pages} страниц — возможна каннибализация`"
                  >каннибализация</span>
                </td>
                <td class="num">{{ fmt(row.clicks) }}</td>
                <td class="num">{{ fmt(row.impressions) }}</td>
                <td class="num">{{ row.ctr }}%</td>
                <td class="num">{{ row.position }}</td>
                <td class="num">{{ row.days }}</td>
                <td class="num">{{ row.pages }}</td>
                <td class="pages">
                  <template v-for="(page, i) in row.topPages" :key="page.path">
                    <span v-if="i > 0" class="pages__sep">·</span>
                    <button
                      type="button"
                      class="pages__link"
                      :title="`${fmt(page.impressions)} показов · ${fmt(page.clicks)} кликов · поз. ${page.position}`"
                      @click="emit('open', page.path)"
                    >{{ page.path }}</button>
                  </template>
                  <span v-if="!row.topPages.length" class="muted">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AnalyticsQueriesResponse, AnalyticsQueryAggregateRow } from 'shared/types/analytics'
import { useOnlineFormatters } from '../Online/composables/useOnlineFormatters'
import { SEO_PERIOD_OPTIONS } from './composables/useAnalyticsSeo'

const props = defineProps<{
  data: AnalyticsQueriesResponse | null
  loading: boolean
  error: string | null
  days: number
}>()

const emit = defineEmits<{
  'update:days': [value: number]
  refresh: []
  open: [path: string]
}>()

const { formatNumber } = useOnlineFormatters()
const fmt = (value: number) => formatNumber(value)

function formatDate(date: string | null): string {
  if (!date) return '—'
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}

const search = ref('')
const onlyCannibalized = ref(false)

type SortKey = 'clicks' | 'impressions' | 'ctr' | 'position' | 'days' | 'pages'
const sortKey = ref<SortKey>('impressions')
const sortDesc = ref(true)

function sortBy(key: SortKey) {
  if (sortKey.value === key) {
    sortDesc.value = !sortDesc.value
  } else {
    sortKey.value = key
    // Для позиции «лучше» — меньшее число
    sortDesc.value = key !== 'position'
  }
}
const arrow = (key: SortKey) => (sortKey.value === key ? (sortDesc.value ? ' ↓' : ' ↑') : '')

const visibleRows = computed<AnalyticsQueryAggregateRow[]>(() => {
  const query = search.value.trim().toLowerCase()
  const rows = (props.data?.rows ?? []).filter((row) => {
    if (onlyCannibalized.value && !row.cannibalized) return false
    return !query || row.query.toLowerCase().includes(query)
  })
  const factor = sortDesc.value ? -1 : 1
  return [...rows].sort((a, b) => (a[sortKey.value] - b[sortKey.value]) * factor)
})
</script>

<style lang="scss" scoped>
.queries {
  display: flex;
  flex-direction: column;
  gap: 14px;

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  &__periods {
    display: inline-flex;
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    overflow: hidden;
  }

  &__period {
    padding: 5px 12px;
    background: transparent;
    border: none;
    border-right: 1px solid var(--crm-border);
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-sm);
    cursor: pointer;
    transition: var(--crm-transition);

    &:last-child { border-right: none; }

    &--active {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
      font-weight: 600;
    }
  }

  &__caption {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__state {
    padding: 40px 0;
    text-align: center;
    color: var(--crm-text-muted);
  }

  &__kpis {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 10px;

    @media (max-width: 1100px) { grid-template-columns: repeat(3, 1fr); }
    @media (max-width: 600px) { grid-template-columns: repeat(2, 1fr); }
  }

  &__kpi {
    padding: 10px 12px;
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
  }

  &__kpi-label {
    font-size: 11px;
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-weight: 600;
  }

  &__kpi-value {
    margin-top: 4px;
    font-size: var(--crm-text-lg);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__card {
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    overflow: hidden;
  }

  &__table-toolbar {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--crm-border);
    flex-wrap: wrap;
  }

  &__search {
    flex: 1;
    min-width: 200px;
    max-width: 360px;
    padding: 6px 10px;
    background: var(--crm-bg-base);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    outline: none;

    &:focus { border-color: var(--crm-border-focus); }
  }

  &__check {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
    cursor: pointer;
    user-select: none;
  }

  &__count {
    margin-left: auto;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__empty {
    padding: 22px 14px;
    text-align: center;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }

  &__table-wrap {
    overflow-x: auto;
  }

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--crm-text-sm);

    th,
    td {
      padding: 7px 10px;
      text-align: left;
      border-bottom: 1px solid var(--crm-border);
      vertical-align: middle;
    }

    th {
      font-size: var(--crm-text-xs);
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--crm-text-muted);
      background: var(--crm-bg-elevated);
      white-space: nowrap;
    }

    tbody tr:last-child td { border-bottom: none; }

    td { color: var(--crm-text-primary); }

    .num {
      text-align: right;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .sortable {
      cursor: pointer;
      user-select: none;

      &:hover { color: var(--crm-text-primary); }
    }

    .query {
      word-break: break-word;
      min-width: 200px;
    }

    .pages {
      white-space: normal;
      min-width: 240px;
      font-size: var(--crm-text-xs);
      color: var(--crm-text-muted);
    }

    .muted { color: var(--crm-text-muted); }
  }
}

.tag {
  display: inline-block;
  margin-left: 6px;
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 10px;
  border: 1px solid;

  &--warn {
    color: var(--crm-warning);
    border-color: var(--crm-warning);
    background: var(--crm-warning-dim);
  }
}

.pages__sep {
  margin: 0 4px;
  color: var(--crm-text-disabled);
}

.pages__link {
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  font-family: var(--crm-font-mono);
  font-size: var(--crm-text-xs);
  color: var(--crm-accent);
  cursor: pointer;

  &:hover { text-decoration: underline; }
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--crm-radius-md);
  border: 1px solid var(--crm-border);
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
  line-height: 1.5;

  &--err {
    background: var(--crm-danger-dim);
    border-color: var(--crm-danger);
  }
}

.spin {
  animation: queries-spin 1s linear infinite;
}

@keyframes queries-spin {
  to { transform: rotate(360deg); }
}
</style>
