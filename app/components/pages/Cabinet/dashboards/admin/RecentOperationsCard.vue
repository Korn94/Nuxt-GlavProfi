<!-- app/components/pages/Cabinet/dashboards/admin/RecentOperationsCard.vue -->
<!-- Последние операции: данные приходят готовыми из /api/dashboard/admin -->
<template>
  <PagesCabinetUiCardsCard title="Последние операции" flush>
    <template #icon><Icon name="mdi:history" size="18" /></template>
    <template #actions>
      <NuxtLink to="/cabinet/operation" class="crm-btn crm-btn--ghost crm-btn--sm">
        Все операции <Icon name="mdi:arrow-right" size="14" />
      </NuxtLink>
    </template>

    <!-- Фильтр по типу операции (показываем последние операции без привязки к периоду) -->
    <div class="ops-tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="filter === tab.value"
        class="ops-tab"
        :class="{ 'ops-tab--active': filter === tab.value }"
        @click="filter = tab.value"
      >
        <Icon :name="tab.icon" size="13" />
        {{ tab.label }}
      </button>
    </div>

    <div v-if="visible.length" class="ops">
      <div v-for="op in visible" :key="op.key" class="op" :class="`op--${op.type}`">
        <div class="op__icon">
          <Icon :name="operationIcon(op)" size="16" />
        </div>
        <div class="op__body">
          <div class="op__top">
            <span class="op__type" :class="operationTagClass(op)">{{ operationTitle(op) }}</span>
            <span class="op__amount" :class="`op__amount--${op.type}`">
              {{ op.type === 'income' ? '+' : '−' }}{{ dashMoney(op.amount) }}
            </span>
          </div>
          <div class="op__bottom">
            <!-- Контрагент: у расходов «Работа», «Зарплата», «Топливо» и др. -->
            <NuxtLink
              v-if="op.contractorType && op.contractorId"
              :to="`/cabinet/contractors/${op.contractorType}/${op.contractorId}`"
              class="op__meta op__meta--link"
            >
              <Icon name="mdi:account-outline" size="12" />
              {{ op.contractorName || contractorLabel(op.contractorType) }}
              <span class="op__meta-sub">{{ contractorLabel(op.contractorType) }}</span>
            </NuxtLink>
            <span v-else-if="needsContractor(op)" class="op__meta op__meta--empty">
              <Icon name="mdi:account-off-outline" size="12" />
              Контрагент не указан
            </span>

            <!-- Объект -->
            <NuxtLink
              v-if="op.objectId"
              :to="`/cabinet/objects/${op.objectId}`"
              class="op__meta op__meta--link"
            >
              <Icon name="mdi:map-marker-outline" size="12" />
              {{ op.objectName || 'Объект не найден' }}
            </NuxtLink>
            <span v-else class="op__meta op__meta--empty">
              <Icon name="mdi:map-marker-off-outline" size="12" />
              Без объекта
            </span>

            <span v-if="op.comment" class="op__meta">
              <Icon name="mdi:comment-outline" size="12" />
              {{ op.comment }}
            </span>

            <span class="op__date">{{ dashDateTime(op.operationDate) }}</span>
          </div>
        </div>
      </div>
    </div>
    <PagesCabinetDashboardsAdminStateBlock v-else icon="mdi:history" :text="emptyText" />

    <template #footer>
      {{ footerText }}
    </template>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DashOperation } from '~/types/adminDashboard'

const props = defineProps<{ items: DashOperation[] }>()

type OperationFilter = 'all' | 'income' | 'expense'

/** Сколько последних операций показываем в карточке */
const VISIBLE_LIMIT = 10

const filter = ref<OperationFilter>('all')

const tabs: Array<{ value: OperationFilter; label: string; icon: string }> = [
  { value: 'all', label: 'Все', icon: 'mdi:format-list-bulleted' },
  { value: 'income', label: 'Приходы', icon: 'mdi:arrow-bottom-left' },
  { value: 'expense', label: 'Расходы', icon: 'mdi:arrow-top-right' }
]

/** Последние операции по выбранной вкладке (с сервера уже отсортированы по дате) */
const visible = computed(() => {
  const list = filter.value === 'all'
    ? props.items
    : props.items.filter(op => op.type === filter.value)
  return list.slice(0, VISIBLE_LIMIT)
})

const CATEGORY_ICONS: Record<string, string> = {
  'Работа': 'mdi:hammer',
  'Налог': 'mdi:currency-usd',
  'Зарплата': 'mdi:cash',
  'Реклама': 'mdi:bullhorn',
  'Кредит': 'mdi:bank',
  'Топливо': 'mdi:gas-station',
  'ГлавПрофи': 'mdi:star'
}

const CONTRACTOR_LABELS: Record<string, string> = {
  master: 'Мастер',
  worker: 'Рабочий',
  foreman: 'Прораб',
  office: 'Офис',
  subcontractor: 'Подрядчик'
}

/** Категории расходов, у которых контрагент обязателен */
const CONTRACTOR_REQUIRED_TYPES = ['Работа', 'Зарплата', 'Топливо']

function operationIcon(op: DashOperation): string {
  if (op.type === 'income') return 'mdi:arrow-bottom-left'
  return (op.category && CATEGORY_ICONS[op.category]) || 'mdi:file-document-outline'
}

function operationTitle(op: DashOperation): string {
  return op.type === 'income' ? 'Приход' : (op.category || 'Расход')
}

function operationTagClass(op: DashOperation): string {
  if (op.type === 'income') return 'op__type--income'
  return op.category ? `op__type--${op.category}` : ''
}

function contractorLabel(type: string | null): string {
  return (type && CONTRACTOR_LABELS[type]) || 'Контрагент'
}

function needsContractor(op: DashOperation): boolean {
  return op.type === 'expense' && !!op.category && CONTRACTOR_REQUIRED_TYPES.includes(op.category)
}

const emptyText = computed(() => {
  if (filter.value === 'income') return 'Приходов пока нет'
  if (filter.value === 'expense') return 'Расходов пока нет'
  return 'Операций пока нет'
})

const footerText = computed(() => {
  const n = visible.value.length
  if (!n) return 'Нет операций'
  if (filter.value === 'income') return `Последние ${n} ${dashPlural(n, ['приход', 'прихода', 'приходов'])}`
  if (filter.value === 'expense') return `Последние ${n} ${dashPlural(n, ['расход', 'расхода', 'расходов'])}`
  return `Показаны последние ${n} ${dashPlural(n, ['операция', 'операции', 'операций'])}`
})
</script>

<style lang="scss" scoped>
.ops-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--crm-border);
}

.ops-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 12px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-sm);
  font-weight: 500;
  cursor: pointer;
  transition: var(--crm-transition);
  white-space: nowrap;

  &:hover {
    border-color: var(--crm-border-hover);
    color: var(--crm-text-primary);
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
    color: var(--crm-accent);

    &:hover {
      background: var(--crm-accent-dim);
    }
  }
}

.ops {
  display: flex;
  flex-direction: column;
  max-height: 440px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--crm-bg-overlay) transparent;
}

.op {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--crm-border);
  transition: var(--crm-transition);

  &:last-child { border-bottom: none; }
  &:hover { background: var(--crm-bg-elevated); }

  &__icon {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &--income &__icon { background: var(--crm-success-dim); color: var(--crm-success); }
  &--expense &__icon { background: var(--crm-danger-dim); color: var(--crm-danger); }

  &__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }

  &__top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

  &__type {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: var(--crm-radius-sm);
    font-size: var(--crm-text-xs);
    font-weight: 600;
    background: var(--crm-bg-overlay);
    color: var(--crm-text-secondary);
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &--income { background: var(--crm-success-dim); color: var(--crm-success); }
    &--Работа { background: rgba(154, 160, 184, .2); color: #9aa0b8; }
    &--Налог { background: var(--crm-danger-dim); color: var(--crm-danger); }
    &--Зарплата { background: var(--crm-success-dim); color: var(--crm-success); }
    &--Реклама { background: var(--crm-warning-dim); color: var(--crm-warning); }
    &--Кредит { background: rgba(232, 93, 158, .15); color: #e85d9e; }
    &--Топливо { background: var(--crm-info-dim); color: var(--crm-info); }
    &--ГлавПрофи { background: var(--crm-accent-dim); color: var(--crm-accent); }
  }

  &__amount {
    font-size: var(--crm-text-md);
    font-weight: 700;
    flex-shrink: 0;
    &--income { color: var(--crm-success); }
    &--expense { color: var(--crm-danger); }
  }

  &__bottom { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

  &__meta {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &--link {
      text-decoration: none;
      transition: var(--crm-transition);

      &:hover { color: var(--crm-accent); }
    }

    &--empty { color: var(--crm-text-disabled); font-style: italic; }
  }

  &__meta-sub {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-disabled);
  }

  &__date { font-size: var(--crm-text-xs); color: var(--crm-text-disabled); margin-left: auto; flex-shrink: 0; }
}
</style>
