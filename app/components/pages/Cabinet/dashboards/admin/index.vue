<!-- app/components/pages/Cabinet/dashboards/admin/index.vue -->
<template>
  <div class="admin-dashboard">
    <PagesCabinetUiLayoutPageTitle title="Главная" icon="mdi:view-dashboard-outline" />

    <div class="admin-dashboard__content">

      <!-- Профиль, быстрые действия, обновление -->
      <div class="profile-card">
        <div class="profile-card__avatar">{{ userInitials }}</div>
        <div class="profile-card__info">
          <div class="profile-card__name">{{ authStore.user?.name || '—' }}</div>
          <div class="profile-card__role">Администратор · обновлено {{ updatedAt }}</div>
        </div>

        <div class="profile-card__actions">
          <button type="button" class="crm-btn crm-btn--income crm-btn--sm" @click="showIncome = true">
            <Icon name="mdi:plus" size="14" /> Приход
          </button>
          <button type="button" class="crm-btn crm-btn--expense crm-btn--sm" @click="showExpense = true">
            <Icon name="mdi:minus" size="14" /> Расход
          </button>
          <NuxtLink to="/cabinet/objects" class="crm-btn crm-btn--ghost crm-btn--sm">
            <Icon name="mdi:office-building-plus-outline" size="14" /> Объект
          </NuxtLink>
          <NuxtLink to="/cabinet/contractors" class="crm-btn crm-btn--ghost crm-btn--sm">
            <Icon name="mdi:account-plus-outline" size="14" /> Контрагент
          </NuxtLink>
        </div>

        <button type="button" class="profile-card__refresh" title="Обновить всё" :disabled="isRefreshing" @click="load()">
          <Icon name="mdi:refresh" size="16" :class="{ spin: isRefreshing || isLoading }" />
        </button>
      </div>

      <PagesCabinetDashboardsAdminPeriodPicker
        :start-date="range.startDate"
        :end-date="range.endDate"
        @change="r => setRange(r.startDate, r.endDate)"
      />

      <!-- Скелетон при первой загрузке -->
      <div v-if="isLoading && !data" class="admin-dashboard__skeleton">
        <div v-for="n in 4" :key="n" class="skeleton-block" />
      </div>

      <!-- Ошибка первой загрузки -->
      <PagesCabinetDashboardsAdminStateBlock v-else-if="!data" error @retry="load()" />

      <template v-else>
        <div v-if="error" class="admin-dashboard__warn">
          <Icon name="mdi:wifi-alert" size="14" />
          Не удалось обновить данные — показаны последние загруженные
        </div>

        <PagesCabinetDashboardsAdminAttentionCard :data="data" />
        <PagesCabinetDashboardsAdminKpiStrip :finance="data.finance" :period="data.period" />
        <PagesCabinetDashboardsAdminFinanceCharts :data="data" />

        <div class="home-grid">
          <PagesCabinetDashboardsAdminProfitabilityCard :data="data" class="home-grid__item home-grid__wide" />
          <PagesCabinetDashboardsAdminObjectStatusCard :data="data" class="home-grid__item" />
          <PagesCabinetDashboardsAdminRecentOperationsCard :items="data.recentOperations" class="home-grid__item" />
          <PagesCabinetDashboardsAdminContractorFinanceCard :data="data" class="home-grid__item" />
          <div class="home-grid__item home-grid__stack">
            <PagesCabinetDashboardsAdminTasksCard :data="data" />
            <PagesCabinetDashboardsWidgetsOnlineWidget />
          </div>
        </div>
      </template>
    </div>

    <PagesCabinetOperationAddIncome :is-open="showIncome" @close="showIncome = false" @income-added="onOperationAdded" />
    <PagesCabinetOperationAddExpense :is-open="showExpense" @close="showExpense = false" @expense-added="onOperationAdded" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAuthStore } from 'stores/auth'
import { useAdminDashboard } from '~/composables/useAdminDashboard'

const authStore = useAuthStore()
const { data, isLoading, isRefreshing, error, range, updatedAt, load, setRange } = useAdminDashboard()

const showIncome = ref(false)
const showExpense = ref(false)

const userInitials = computed(() => {
  const name = authStore.user?.name || ''
  return name.split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase() || '?'
})

/** После добавления прихода/расхода сразу перезагружаем сводку */
function onOperationAdded() {
  load()
}
</script>

<style lang="scss" scoped>
.admin-dashboard {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__content {
    padding: 20px 24px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }

  &__skeleton { display: flex; flex-direction: column; gap: 16px; }

  &__warn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    background: var(--crm-warning-dim);
    border-radius: var(--crm-radius-md);
    font-size: var(--crm-text-sm);
    color: var(--crm-warning);
  }
}

.skeleton-block {
  height: 120px;
  border-radius: var(--crm-radius-lg);
  background: linear-gradient(90deg, var(--crm-bg-elevated) 25%, var(--crm-bg-overlay) 50%, var(--crm-bg-elevated) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.6s infinite;
}

.profile-card {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 14px 16px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &__avatar {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);
    font-size: var(--crm-text-md);
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__info { flex: 1; min-width: 160px; }

  &__name {
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__role { font-size: var(--crm-text-sm); color: var(--crm-text-muted); margin-top: 1px; }

  &__actions { display: flex; flex-wrap: wrap; gap: 8px; }

  &__refresh {
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-muted);
    cursor: pointer;
    flex-shrink: 0;
    transition: var(--crm-transition);

    &:hover:not(:disabled) {
      background: var(--crm-bg-elevated);
      border-color: var(--crm-border-hover);
      color: var(--crm-text-primary);
    }
  }
}

.home-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;

  &__item { min-width: 0; }
  &__wide { grid-column: 1 / -1; }
  &__stack { display: flex; flex-direction: column; gap: 16px; }

  @media (max-width: 1100px) { grid-template-columns: minmax(0, 1fr); }
}

.spin { animation: spin 1s linear infinite; }

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

@media (max-width: 767.98px) {
  .admin-dashboard__content { padding: 16px; }
}
</style>
