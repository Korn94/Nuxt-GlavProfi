<!-- app/components/pages/Cabinet/Analytics/PagesTable.vue -->
<!--
  Таблица публичных страниц: поиск, фильтр «только с данными», кнопка обновления
  с числом недостающих дней (не больше окна в 90 дней).
-->
<template>
  <div class="table-card">
    <div class="toolbar">
      <input v-model="search" class="toolbar__search" type="search" placeholder="Поиск по адресу страницы…">
      <label class="toolbar__check">
        <input v-model="onlyWithData" type="checkbox">
        Только с данными
      </label>
      <span class="toolbar__count">{{ filtered.length }} из {{ pages.length }}</span>
    </div>

    <div v-if="loading" class="state">Загрузка списка страниц…</div>
    <div v-else-if="!pages.length" class="state">Страницы не найдены — проверьте /sitemap.xml</div>
    <div v-else-if="!filtered.length" class="state">Ничего не найдено</div>

    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Страница</th>
            <th class="num">Дней</th>
            <th>Данные за</th>
            <th class="num">Клики</th>
            <th class="num">Показы</th>
            <th class="action">Обновление</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="page in filtered"
            :key="page.path"
            :class="{ 'row--link': page.hasData }"
            @click="page.hasData && $emit('open', page.path)"
          >
            <td>
              <div class="path">
                <span class="path__text">{{ page.path }}</span>
                <span v-if="page.lastError && !page.pendingDays" class="tag tag--err" :title="page.lastError">ошибка</span>
                <span v-if="page.pendingDays" class="tag tag--warn">ждём Яндекс: {{ page.pendingDays }} дн.</span>
              </div>
            </td>
            <td class="num">{{ page.coveredDays }}<span class="muted"> / {{ windowDays }}</span></td>
            <td class="muted">
              <template v-if="page.firstDate && page.lastDate">
                {{ short(page.firstDate) }} — {{ short(page.lastDate) }}
              </template>
              <template v-else>—</template>
            </td>
            <td class="num">{{ page.hasData ? fmt(page.totalClicks) : '—' }}</td>
            <td class="num">{{ page.hasData ? fmt(page.totalImpressions) : '—' }}</td>
            <td class="action" @click.stop>
              <button
                class="crm-btn crm-btn--sm"
                :class="page.coveredDays ? 'crm-btn--ghost' : ''"
                :disabled="disabled(page)"
                :title="hint(page)"
                @click="$emit('refresh', page.path)"
              >
                <Icon
                  :name="starting.has(page.path) ? 'mdi:loading' : 'mdi:download'"
                  size="14"
                  :class="{ spin: starting.has(page.path) }"
                />
                {{ label(page) }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AnalyticsPageRow } from 'shared/types/analytics'

const props = defineProps<{
  pages: AnalyticsPageRow[]
  loading: boolean
  starting: Set<string>
  configured: boolean
  quotaRemaining: number
  windowDays: number
}>()

defineEmits<{
  refresh: [path: string]
  open: [path: string]
}>()

const search = ref('')
const onlyWithData = ref(false)

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  return props.pages.filter((page) => {
    if (onlyWithData.value && !page.hasData) return false
    return !query || page.path.toLowerCase().includes(query)
  })
})

const numberFormat = new Intl.NumberFormat('ru-RU')
const fmt = (value: number) => numberFormat.format(value)

function short(date: string): string {
  const [, m, d] = date.split('-')
  return `${d}.${m}`
}

/** Подпись кнопки: «Загрузить N дн.» для новых, «Обновить +N дн.» для остальных */
function label(page: AnalyticsPageRow): string {
  if (props.starting.has(page.path)) return 'Запуск…'
  if (page.missingDays === 0) return page.pendingDays ? 'Ожидание' : 'Актуально'
  const days = Math.min(page.missingDays, props.windowDays)
  return page.coveredDays ? `Обновить +${days} дн.` : `Загрузить ${days} дн.`
}

function disabled(page: AnalyticsPageRow): boolean {
  return !props.configured || props.starting.has(page.path) || page.missingDays === 0 || props.quotaRemaining <= 0
}

function hint(page: AnalyticsPageRow): string {
  if (props.quotaRemaining <= 0) return 'Суточный лимит Яндекса исчерпан'
  if (page.missingDays === 0) {
    return page.pendingDays ? 'Выгрузка уже запрошена, ждём ответа Яндекса' : 'Все доступные дни загружены'
  }
  const days = Math.min(page.missingDays, props.quotaRemaining)
  return `Будет потрачено запросов: ${days} (осталось ${props.quotaRemaining})`
}
</script>

<style lang="scss" scoped>
.table-card {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  overflow: hidden;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--crm-border);
  flex-wrap: wrap;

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

    &:focus {
      border-color: var(--crm-border-focus);
    }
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
}

.state {
  padding: 28px 14px;
  text-align: center;
  color: var(--crm-text-muted);
  font-size: var(--crm-text-sm);
}

.table-wrap {
  overflow-x: auto;
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--crm-text-sm);

  th,
  td {
    padding: 8px 14px;
    text-align: left;
    border-bottom: 1px solid var(--crm-border);
    white-space: nowrap;
  }

  th {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--crm-text-muted);
    background: var(--crm-bg-elevated);
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  td {
    color: var(--crm-text-primary);
    vertical-align: middle;
  }

  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .action {
    text-align: right;
  }

  .muted {
    color: var(--crm-text-muted);
  }
}

.row--link {
  cursor: pointer;

  &:hover td {
    background: var(--crm-bg-overlay);
  }

  .path__text {
    color: var(--crm-accent);
  }
}

.path {
  display: flex;
  align-items: center;
  gap: 8px;

  &__text {
    font-family: var(--crm-font-mono);
    font-size: var(--crm-text-sm);
  }
}

.tag {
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

  &--err {
    color: var(--crm-danger);
    border-color: var(--crm-danger);
    background: var(--crm-danger-dim);
  }
}

.spin {
  animation: analytics-table-spin 1s linear infinite;
}

@keyframes analytics-table-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>

