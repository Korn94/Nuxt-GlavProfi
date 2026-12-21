<!-- app/components/pages/Cabinet/dashboards/admin/ObjectStatusCard.vue -->
<!-- Статусы объектов, просроченные и ближайшие по сроку, документооборот -->
<template>
  <PagesCabinetUiCardsCard title="Объекты" flush>
    <template #icon><Icon name="mdi:office-building-outline" size="18" /></template>
    <template #actions>
      <NuxtLink to="/cabinet/objects" class="crm-btn crm-btn--ghost crm-btn--sm">
        Все объекты <Icon name="mdi:arrow-right" size="14" />
      </NuxtLink>
    </template>

    <div class="obj">
      <div class="obj__stats">
        <div v-for="s in stats" :key="s.key" class="stat" :class="`stat--${s.key}`">
          <div class="stat__icon"><Icon :name="s.icon" size="20" /></div>
          <div class="stat__info">
            <span class="stat__value">{{ s.value }}</span>
            <span class="stat__label">{{ s.label }}</span>
          </div>
        </div>
      </div>

      <!-- Просроченные -->
      <div v-if="objects.overdue.length" class="obj__section">
        <div class="obj__section-head obj__section-head--danger">
          <span><Icon name="mdi:calendar-alert" size="14" /> Просроченные объекты</span>
          <span class="badge badge--danger">{{ objects.overdueTotal }}</span>
        </div>
        <NuxtLink v-for="o in objects.overdue" :key="o.id" :to="`/cabinet/objects/${o.id}`" class="row row--danger">
          <span class="row__main">
            <span class="row__name">{{ o.name }}</span>
            <span class="row__sub">{{ o.address || 'Адрес не указан' }}</span>
          </span>
          <span class="row__side">
            <span class="row__sub">{{ o.foremanName || 'Прораб не назначен' }}</span>
            <span class="row__accent row__accent--danger">
              +{{ o.daysOverdue }} {{ dashPlural(o.daysOverdue || 0, ['день', 'дня', 'дней']) }}
            </span>
          </span>
        </NuxtLink>
        <div v-if="objects.overdueTotal > objects.overdue.length" class="obj__more">
          и ещё {{ objects.overdueTotal - objects.overdue.length }}
        </div>
      </div>

      <!-- Скоро срок -->
      <div v-if="objects.upcoming.length" class="obj__section">
        <div class="obj__section-head obj__section-head--warning">
          <span><Icon name="mdi:calendar-clock" size="14" /> Срок сдачи ближайшие 14 дней</span>
          <span class="badge badge--warning">{{ objects.upcomingTotal }}</span>
        </div>
        <NuxtLink v-for="o in objects.upcoming" :key="o.id" :to="`/cabinet/objects/${o.id}`" class="row row--warning">
          <span class="row__main">
            <span class="row__name">{{ o.name }}</span>
            <span class="row__sub">{{ o.foremanName || 'Прораб не назначен' }}</span>
          </span>
          <span class="row__accent row__accent--warning">
            {{ o.daysLeft === 0 ? 'сегодня' : `через ${o.daysLeft} ${dashPlural(o.daysLeft || 0, ['день', 'дня', 'дней'])}` }}
          </span>
        </NuxtLink>
      </div>

      <!-- Документооборот -->
      <div class="obj__section">
        <div class="obj__section-head"><span>Документооборот</span></div>
        <div class="docs">
          <div v-for="g in docGroups" :key="g.key" class="docs__col">
            <div class="docs__label">{{ g.label }} <span class="badge">{{ g.count }}</span></div>
            <div v-for="d in g.items" :key="d.label" class="docs__item">
              <Icon :name="d.icon" size="14" class="docs__icon" />
              <span class="docs__text">{{ d.label }}</span>
              <span class="docs__value" :class="{ 'docs__value--warn': d.value > 0 }">{{ d.value }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdminDashboardData } from '~/types/adminDashboard'

const props = defineProps<{ data: AdminDashboardData }>()

const objects = computed(() => props.data.objects)

const stats = computed(() => [
  { key: 'active', icon: 'mdi:play-circle-outline', value: objects.value.stats.active, label: 'Активные' },
  { key: 'waiting', icon: 'mdi:clock-outline', value: objects.value.stats.waiting, label: 'Ожидание' },
  { key: 'done', icon: 'mdi:check-circle-outline', value: objects.value.stats.completed, label: 'Завершены' },
  { key: 'late', icon: 'mdi:calendar-alert', value: objects.value.overdueTotal, label: 'Просрочены' }
])

const docItems = (d: AdminDashboardData['documents']['inProgress']) => [
  { icon: 'mdi:file-sign', label: 'Неподписанные договоры', value: d.unsignedContracts },
  { icon: 'mdi:receipt-text-outline', label: 'Счета без оплаты', value: d.unpaidInvoices },
  { icon: 'mdi:file-clock-outline', label: 'Акты на подписание', value: d.actsToSign }
]

const docGroups = computed(() => [
  { key: 'progress', label: 'В работе', count: objects.value.stats.inProgress, items: docItems(props.data.documents.inProgress) },
  { key: 'done', label: 'Завершённые', count: objects.value.stats.completed, items: docItems(props.data.documents.completed) }
])
</script>

<style lang="scss" scoped>
.obj { display: flex; flex-direction: column; }

.obj__stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border-bottom: 1px solid var(--crm-border);

  @media (max-width: 700px) { grid-template-columns: repeat(2, 1fr); }
}

.stat {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-right: 1px solid var(--crm-border);

  &:last-child { border-right: none; }

  &__icon {
    width: 36px;
    height: 36px;
    border-radius: var(--crm-radius-md);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__info { display: flex; flex-direction: column; gap: 2px; }
  &__value { font-size: var(--crm-text-xl); font-weight: 700; color: var(--crm-text-primary); line-height: 1; }
  &__label { font-size: var(--crm-text-xs); color: var(--crm-text-muted); }

  &--active .stat__icon { background: var(--crm-accent-dim); color: var(--crm-accent); }
  &--waiting .stat__icon { background: var(--crm-warning-dim); color: var(--crm-warning); }
  &--done .stat__icon { background: var(--crm-success-dim); color: var(--crm-success); }
  &--late .stat__icon { background: var(--crm-danger-dim); color: var(--crm-danger); }
}

.obj__section {
  padding: 14px 16px;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  flex-direction: column;
  gap: 6px;

  &:last-child { border-bottom: none; }

  &-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-secondary);

    span:first-child { display: inline-flex; align-items: center; gap: 5px; }
    &--danger { color: var(--crm-danger); }
    &--warning { color: var(--crm-warning); }
  }
}

.obj__more { font-size: var(--crm-text-xs); color: var(--crm-text-muted); text-align: center; }

.badge {
  font-size: var(--crm-text-xs);
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 10px;
  background: var(--crm-bg-overlay);
  color: var(--crm-text-muted);

  &--danger { background: var(--crm-danger-dim); color: var(--crm-danger); }
  &--warning { background: var(--crm-warning-dim); color: var(--crm-warning); }
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 12px;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  text-decoration: none;
  transition: var(--crm-transition);

  &--danger { background: var(--crm-danger-dim); border-color: rgba(242, 95, 92, 0.2); }
  &--warning { background: var(--crm-warning-dim); border-color: rgba(245, 166, 35, 0.2); }
  &:hover { border-color: var(--crm-border-hover); }

  &__main, &__side { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  &__side { align-items: flex-end; flex-shrink: 0; }

  &__name {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__sub {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__accent {
    font-size: var(--crm-text-sm);
    font-weight: 700;
    flex-shrink: 0;
    &--danger { color: var(--crm-danger); }
    &--warning { color: var(--crm-warning); }
  }
}

.docs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;

  @media (max-width: 600px) { grid-template-columns: 1fr; }

  &__col { display: flex; flex-direction: column; gap: 4px; }

  &__label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 6px;
    margin-bottom: 2px;
    border-bottom: 1px solid var(--crm-border);
    font-size: var(--crm-text-xs);
    font-weight: 600;
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    background: var(--crm-bg-elevated);
    border-radius: var(--crm-radius-md);
  }

  &__icon { color: var(--crm-text-muted); flex-shrink: 0; }
  &__text { flex: 1; font-size: var(--crm-text-xs); color: var(--crm-text-secondary); }
  &__value { font-size: var(--crm-text-sm); font-weight: 700; color: var(--crm-text-primary); &--warn { color: var(--crm-warning); } }
}
</style>
