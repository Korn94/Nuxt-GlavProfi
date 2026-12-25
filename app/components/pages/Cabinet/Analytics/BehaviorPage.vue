<!-- app/components/pages/Cabinet/Analytics/BehaviorPage.vue -->
<!--
  Поведение одной страницы (блок вкладки «Поведение»): тепловая карта кликов,
  топ кликабельных элементов, карта скролла, поля форм, проблемные клики и ошибки.
  Данные: GET /api/search-analytics/behavior/page (загружает родитель).
-->
<template>
  <div class="bpage">
    <div v-if="error" class="notice notice--err">
      <Icon name="mdi:alert-circle-outline" size="18" />
      <div>{{ error }}</div>
    </div>
    <div v-else-if="loading && !data" class="bpage__state">Загрузка поведения страницы…</div>
    <div v-else-if="!data || !data.views" class="bpage__state">По этой странице пока нет просмотров за период</div>

    <template v-else>
      <!-- Тепловая карта кликов -->
      <div class="bpage__section">
        <div class="bpage__section-title">
          Тепловая карта кликов
          <span class="bpage__chip">{{ formatNumber(totalClicks) }} кликов · {{ formatNumber(data.views) }} просмотров</span>
        </div>
        <div v-if="!data.clickMap.length" class="bpage__empty">
          Клики ещё не собраны (данные появляются после первых визитов с включённым UX-сбором)
        </div>
        <template v-else>
          <div class="bpage__heat-wrap">
            <div class="bpage__heat">
              <div
                v-for="cell in heatCells"
                :key="`${cell.x}:${cell.y}`"
                class="bpage__heat-cell"
                :style="{ left: `${cell.left}%`, top: `${cell.top}%`, opacity: cell.alpha }"
                :title="`Клик: x ${cell.x}%, y ${cell.y}% — ${formatNumber(cell.clicks)}`"
              />
              <div
                v-for="landmark in data.landmarks"
                :key="`lm-${landmark.id}`"
                class="bpage__heat-landmark"
                :style="{ top: `${heatLandmarkTop(landmark)}%` }"
              >
                <span>{{ landmark.label }}</span>
              </div>
            </div>
            <div class="bpage__heat-legend">
              <span>0%</span>
              <div class="bpage__heat-legend-bar" />
              <span>100% ширины</span>
              <span class="bpage__heat-legend-v">↓ высота страницы</span>
            </div>
          </div>
          <div class="bpage__caption">
            Схема документа: клетка = 5% ширины/высоты страницы. Клики по координатам (pageX/pageY), без записи видео.
          </div>
        </template>
      </div>

      <!-- Топ кликабельных элементов -->
      <div v-if="data.clickTargets.length" class="bpage__section">
        <div class="bpage__section-title">Топ кликабельных элементов</div>
        <div class="bpage__table-wrap">
          <table class="bpage__table">
            <thead>
              <tr><th>Элемент / подпись</th><th class="num">Кликов</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in data.clickTargets" :key="row.label">
                <td>{{ row.label }}</td>
                <td class="num">{{ formatNumber(row.clicks) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Карта скролла -->
      <div class="bpage__section">
        <div class="bpage__section-title">Карта скролла</div>
        <div class="bpage__cols">
          <div class="bpage__col">
            <div class="bpage__col-title">Доходимость по глубине</div>
            <div class="bpage__bars">
              <div v-for="point in scrollKeyPoints" :key="point.pct" class="bpage__bar-row">
                <span class="bpage__bar-label">{{ point.pct }}%</span>
                <div class="bpage__bar">
                  <div class="bpage__bar-fill" :style="{ width: `${Math.min(100, point.share)}%` }" />
                </div>
                <span class="bpage__bar-value">{{ point.share }}%</span>
              </div>
            </div>
          </div>
          <div class="bpage__col">
            <div class="bpage__col-title">Секции-ориентиры</div>
            <div v-if="!data.landmarkReach.length" class="bpage__empty">
              Схема секций появится после визитов (или на странице нет секций)
            </div>
            <div v-else class="bpage__bars">
              <div v-for="item in data.landmarkReach" :key="`${item.id}-${item.top}`" class="bpage__bar-row">
                <span class="bpage__bar-label bpage__bar-label--wide" :title="`${item.label} · ${item.top}% высоты`">
                  {{ item.label }}
                </span>
                <div class="bpage__bar">
                  <div class="bpage__bar-fill bpage__bar-fill--success" :style="{ width: `${Math.min(100, item.reachPct)}%` }" />
                </div>
                <span class="bpage__bar-value">{{ item.reachPct }}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Поля форм, проблемные клики и ошибки (показываются и без просмотров) -->
    <template v-if="data">
      <div v-if="data.formFields.length || data.formDropoff.length" class="bpage__section">
        <div class="bpage__section-title">Поля форм</div>
        <div class="bpage__cols">
          <div class="bpage__col">
            <div class="bpage__col-title">Фокусы и ошибки полей</div>
            <div class="bpage__table-wrap">
              <table class="bpage__table">
                <thead>
                  <tr><th>Форма</th><th>Поле</th><th class="num">Фокусов</th><th class="num">Ошибок</th></tr>
                </thead>
                <tbody>
                  <tr v-for="row in data.formFields" :key="`${row.source}|${row.field}`">
                    <td>{{ row.source }}</td>
                    <td class="mono">{{ row.field }}</td>
                    <td class="num">{{ formatNumber(row.focuses) }}</td>
                    <td class="num" :class="{ danger: row.errors > 0 }">{{ formatNumber(row.errors) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="bpage__col">
            <div class="bpage__col-title">Поле отвала (фокус был, отправки нет)</div>
            <div v-if="!data.formDropoff.length" class="bpage__empty">Брошенных форм не зафиксировано</div>
            <div v-else class="bpage__table-wrap">
              <table class="bpage__table">
                <thead>
                  <tr><th>Форма</th><th>Поле</th><th class="num">Визитов</th></tr>
                </thead>
                <tbody>
                  <tr v-for="row in data.formDropoff" :key="`${row.source}|${row.field}`">
                    <td>{{ row.source }}</td>
                    <td class="mono">{{ row.field }}</td>
                    <td class="num">{{ formatNumber(row.sessions) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div v-if="data.ux.length || data.errors.length" class="bpage__cols">
        <div v-if="data.ux.length" class="bpage__col">
          <div class="bpage__col-title">Проблемные клики на странице</div>
          <div class="bpage__table-wrap">
            <table class="bpage__table">
              <thead>
                <tr><th>Тип</th><th>Цель</th><th class="num">Событий</th></tr>
              </thead>
              <tbody>
                <tr v-for="row in data.ux" :key="`${row.type}:${row.target}`">
                  <td>{{ row.type === 'rage_click' ? 'rage' : 'dead' }}</td>
                  <td>{{ row.target }}</td>
                  <td class="num">{{ formatNumber(row.total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div v-if="data.errors.length" class="bpage__col">
          <div class="bpage__col-title">Ошибки клиента на странице</div>
          <div class="bpage__table-wrap">
            <table class="bpage__table">
              <thead>
                <tr><th>Ошибка</th><th class="num">Срабатываний</th><th class="num">Визитов</th><th>Последняя</th></tr>
              </thead>
              <tbody>
                <tr v-for="row in data.errors" :key="row.fingerprint">
                  <td class="bpage__error">
                    <div>{{ row.message }}</div>
                    <div v-if="row.source" class="bpage__sub">{{ row.source }}</div>
                  </td>
                  <td class="num">{{ formatNumber(row.count) }}</td>
                  <td class="num">{{ formatNumber(row.sessions) }}</td>
                  <td>{{ formatFullDateTime(row.lastSeenAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BehaviorLandmark, BehaviorPageResponse } from 'shared/types/behavior'
import { useOnlineFormatters } from '../Online/composables/useOnlineFormatters'

const props = defineProps<{
  data: BehaviorPageResponse | null
  loading: boolean
  error: string | null
}>()

const { formatNumber, formatFullDateTime } = useOnlineFormatters()

/**
 * Позиция ориентира на тепловой карте: шкала документа (docTop — как у кликов),
 * для старых схем без docTop — прокручиваемая шкала (top).
 */
function heatLandmarkTop(landmark: BehaviorLandmark): number {
  const value = landmark.docTop ?? landmark.top
  return Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0))
}

const totalClicks = computed(() =>
  (props.data?.clickMap || []).reduce((sum, cell) => sum + cell.clicks, 0)
)

/** Ячейки тепловой карты: позиция в % документа + прозрачность по плотности кликов */
const heatCells = computed(() => {
  const cells = props.data?.clickMap || []
  const max = cells.reduce((m, cell) => Math.max(m, cell.clicks), 0) || 1
  return cells.map(cell => ({
    x: cell.x,
    y: cell.y,
    clicks: cell.clicks,
    left: Math.min(95, Math.max(0, cell.x)),
    top: Math.min(95, Math.max(0, cell.y)),
    alpha: Math.round((0.18 + 0.72 * (cell.clicks / max)) * 100) / 100
  }))
})

/** Ключевые уровни кривой скролла для компактного графика */
const scrollKeyPoints = computed(() => {
  const wanted = new Set([10, 25, 50, 75, 90, 100])
  return (props.data?.scrollReach || []).filter(point => wanted.has(point.pct))
})
</script>

<style lang="scss" scoped>
.bpage {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 12px 14px 16px;

  &__state {
    padding: 24px 0;
    text-align: center;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }

  &__section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__section-title {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  &__col-title {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--crm-text-muted);
    margin-bottom: 6px;
  }

  &__chip {
    font-size: var(--crm-text-xs);
    font-weight: 500;
    color: var(--crm-text-secondary);
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: 999px;
    padding: 1px 8px;
  }

  &__empty,
  &__caption {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__empty { padding: 10px 0; }

  &__heat-wrap {
    display: flex;
    gap: 12px;
    align-items: stretch;
  }

  &__heat {
    position: relative;
    flex: 1;
    min-width: 180px;
    height: 380px;
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    background-color: var(--crm-bg-base);
    background-image:
      linear-gradient(to right, var(--crm-border) 1px, transparent 1px),
      linear-gradient(to bottom, var(--crm-border) 1px, transparent 1px);
    background-size: 5% 5%;
    overflow: hidden;
  }

  &__heat-cell {
    position: absolute;
    width: 5%;
    height: 5%;
    background: var(--crm-accent);
    border-radius: 2px;
  }

  &__heat-landmark {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px dashed var(--crm-warning);
    pointer-events: none;

    span {
      position: absolute;
      right: 4px;
      top: -14px;
      font-size: 10px;
      color: var(--crm-warning);
      background: var(--crm-bg-base);
      padding: 0 3px;
      border-radius: 3px;
      max-width: 70%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &__heat-legend {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    font-size: 10px;
    color: var(--crm-text-muted);
    min-width: 62px;

    &-bar {
      width: 10px;
      height: 60px;
      border-radius: 3px;
      background: var(--crm-accent);
      opacity: 0.6;
    }

    &-v {
      writing-mode: vertical-rl;
      color: var(--crm-text-muted);
    }
  }

  &__cols {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px;

    @media (max-width: 1000px) { grid-template-columns: 1fr; }
  }

  &__col { min-width: 0; }

  &__bars { display: flex; flex-direction: column; gap: 5px; }

  &__bar-row {
    display: grid;
    grid-template-columns: 44px 1fr 48px;
    align-items: center;
    gap: 8px;
    font-size: var(--crm-text-xs);
  }

  &__bar-label {
    color: var(--crm-text-secondary);
    font-variant-numeric: tabular-nums;

    &--wide {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 120px;
    }
  }

  &__bar {
    height: 8px;
    border-radius: 4px;
    background: var(--crm-bg-elevated);
    overflow: hidden;
  }

  &__bar-fill {
    height: 100%;
    background: var(--crm-accent);
    border-radius: 4px;
    min-width: 2px;

    &--success { background: var(--crm-success); }
  }

  &__bar-value {
    text-align: right;
    color: var(--crm-text-primary);
    font-variant-numeric: tabular-nums;
  }

  &__table-wrap { overflow-x: auto; }

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--crm-text-xs);

    th,
    td {
      padding: 6px 8px;
      text-align: left;
      border-bottom: 1px solid var(--crm-border);
      white-space: nowrap;
      vertical-align: top;
    }

    th {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--crm-text-muted);
      background: var(--crm-bg-elevated);
    }

    tbody tr:last-child td { border-bottom: none; }

    td { color: var(--crm-text-primary); }

    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .mono { font-family: var(--crm-font-mono); }
    .danger { color: var(--crm-danger); }
  }

  &__error {
    white-space: normal;
    max-width: 360px;
    font-family: var(--crm-font-mono);
    word-break: break-word;
  }

  &__sub {
    font-size: 10px;
    color: var(--crm-text-muted);
    font-family: var(--crm-font-mono);
    word-break: break-all;
  }
}
</style>
