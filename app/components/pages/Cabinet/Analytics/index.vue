<!-- app/components/pages/Cabinet/Analytics/index.vue -->
<!--
  Страница «Аналитика» (/cabinet/analytics): статистика поисковых запросов Яндекса
  и сквозная аналитика «поиск → сайт → обращение». Только для admin.

  Вкладки:
  - «Сбор данных»: квота Яндекса, выгрузки, таблица страниц (как раньше);
  - «SEO + поведение»: сквозная таблица страниц (Яндекс × онлайн), KPI, график, «возможности»;
  - «Запросы»: поисковые запросы по всему сайту и каннибализация;
  - «Поведение»: вовлечённость, карта кликов/скролла, пути пользователей,
    проблемные клики и ошибки клиента (собственный трекер, без Вебвизора).
  Клик по странице → /cabinet/analytics/page?path=…
-->
<template>
  <div class="analytics-page">
    <PagesCabinetUiLayoutPageTitle title="Аналитика" icon="mdi:chart-line" :badge="pages.length || undefined">
      <template #subtitle>Поисковые запросы Яндекса и поведение на сайте</template>
      <template #actions>
        <template v-if="tab === 'collect'">
          <button
            class="crm-btn crm-btn--ghost crm-btn--sm"
            :disabled="checking || !data?.configured"
            title="Забрать готовые отчёты у Яндекса прямо сейчас"
            @click="checkTasks"
          >
            <Icon name="mdi:cloud-download-outline" size="14" :class="{ spin: checking }" />
            {{ checking ? '···' : 'Проверить выгрузки' }}
          </button>
          <button class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="loading" @click="load()">
            <Icon name="mdi:refresh" size="14" :class="{ spin: loading }" />
            Обновить
          </button>
        </template>
      </template>
    </PagesCabinetUiLayoutPageTitle>

    <div class="analytics-page__content">
      <div class="analytics-tabs">
        <button
          v-for="item in tabs"
          :key="item.key"
          type="button"
          class="analytics-tabs__btn"
          :class="{ 'analytics-tabs__btn--active': tab === item.key }"
          @click="switchTab(item.key)"
        >{{ item.label }}</button>
      </div>

      <template v-if="tab === 'collect'">
        <div v-if="data && !data.configured" class="notice notice--warn">
          <Icon name="mdi:key-alert-outline" size="18" />
          <div>
            Интеграция с Яндекс Вебмастером не настроена. Добавьте в <code>.env</code> переменные
            <code>YANDEX_WEBMASTER_TOKEN</code>, <code>YANDEX_WEBMASTER_USER_ID</code> и
            <code>YANDEX_WEBMASTER_HOST_ID</code> и перезапустите сервер.
          </div>
        </div>

        <div v-if="data?.apiError" class="notice notice--err">
          <Icon name="mdi:alert-circle-outline" size="18" />
          <div>{{ data.apiError }}</div>
        </div>

        <div v-if="error" class="notice notice--err">
          <Icon name="mdi:alert-circle-outline" size="18" />
          <div>{{ error }}</div>
          <button class="crm-btn crm-btn--ghost crm-btn--sm" @click="load()">Повторить</button>
        </div>

        <PagesCabinetAnalyticsSummary
          v-if="data"
          :data="data"
          :toggling-auto="togglingAuto"
          @toggle-auto="setAuto"
        />

        <PagesCabinetAnalyticsPagesTable
          :pages="pages"
          :loading="loading && !data"
          :starting="starting"
          :configured="Boolean(data?.configured)"
          :quota-remaining="data?.quota.remaining ?? 0"
          :window-days="data?.windowDays ?? 90"
          @refresh="refreshPage"
          @open="openPage"
        />
      </template>

      <template v-else-if="tab === 'overview'">
        <PagesCabinetAnalyticsSeoOverview
          :overview="overview"
          :loading="overviewLoading"
          :error="overviewError"
          :days="days"
          @update:days="onDaysChange"
          @refresh="loadOverview"
          @open="openPage"
        />
        <PagesCabinetAnalyticsSeoOpportunities
          :data="opportunities"
          :loading="overviewLoading"
          @open="openPage"
        />
      </template>

      <template v-else-if="tab === 'queries'">
        <PagesCabinetAnalyticsSeoQueries
          :data="queries"
          :loading="queriesLoading"
          :error="queriesError"
          :days="days"
          @update:days="onDaysChange"
          @refresh="loadQueries"
          @open="openPage"
        />
      </template>

      <template v-else-if="tab === 'behavior'">
        <PagesCabinetAnalyticsBehavior
          :days="days"
          @update:days="onDaysChange"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAnalyticsPages } from './composables/useAnalyticsPages'
import { useAnalyticsSeo } from './composables/useAnalyticsSeo'

const router = useRouter()

const {
  data,
  pages,
  loading,
  error,
  starting,
  checking,
  togglingAuto,
  load,
  refreshPage,
  checkTasks,
  setAuto,
  start,
} = useAnalyticsPages()

const {
  days,
  overview,
  queries,
  opportunities,
  overviewLoading,
  queriesLoading,
  overviewError,
  queriesError,
  loadOverview,
  loadQueries,
} = useAnalyticsSeo()

type TabKey = 'collect' | 'overview' | 'queries' | 'behavior'
const tab = ref<TabKey>('collect')

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'collect', label: 'Сбор данных' },
  { key: 'overview', label: 'SEO + поведение' },
  { key: 'queries', label: 'Запросы' },
  { key: 'behavior', label: 'Поведение' },
]

/** Загрузить данные активной вкладки (сквозные вкладки грузятся лениво) */
function loadActiveTab() {
  if (tab.value === 'overview') loadOverview()
  else if (tab.value === 'queries') loadQueries()
}

function switchTab(next: TabKey) {
  if (tab.value === next) return
  tab.value = next
  loadActiveTab()
}

function onDaysChange(value: number) {
  days.value = value
  loadActiveTab()
}

function openPage(path: string) {
  router.push({ path: '/cabinet/analytics/page', query: { path } })
}

onMounted(start)
</script>

<style lang="scss" scoped>
.analytics-page {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__content {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px 24px 40px;

    @media (max-width: 767.98px) {
      padding: 12px 16px 32px;
    }
  }
}

.analytics-tabs {
  display: inline-flex;
  align-self: flex-start;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  overflow: hidden;

  &__btn {
    padding: 7px 14px;
    background: transparent;
    border: none;
    border-right: 1px solid var(--crm-border);
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-sm);
    cursor: pointer;
    transition: var(--crm-transition);

    &:last-child { border-right: none; }

    &:hover { color: var(--crm-text-primary); }

    &--active {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
      font-weight: 600;
    }
  }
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

  code {
    font-family: var(--crm-font-mono);
    font-size: var(--crm-text-xs);
    padding: 1px 5px;
    border-radius: var(--crm-radius-sm);
    background: var(--crm-bg-overlay);
    color: var(--crm-text-primary);
  }

  &--warn {
    background: var(--crm-warning-dim);
    border-color: var(--crm-warning);
  }

  &--err {
    background: var(--crm-danger-dim);
    border-color: var(--crm-danger);
  }
}

.spin {
  animation: analytics-spin 1s linear infinite;
}

@keyframes analytics-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
