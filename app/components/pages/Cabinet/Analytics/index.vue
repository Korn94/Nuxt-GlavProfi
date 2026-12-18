<!-- app/components/pages/Cabinet/Analytics/index.vue -->
<!--
  Страница «Аналитика» (/cabinet/analytics): сбор статистики поисковых запросов
  из Яндекс Вебмастера по публичным страницам (список — из sitemap.xml).

  - плашки: остаток суточной квоты (100 запросов), выгрузки в ожидании, автосбор;
  - таблица страниц: сколько дней сохранено, сколько можно догрузить, кнопка обновления;
  - клик по странице с данными → /cabinet/analytics/page?path=…
-->
<template>
  <div class="analytics-page">
    <PagesCabinetUiLayoutPageTitle title="Аналитика" icon="mdi:chart-line" :badge="pages.length || undefined">
      <template #subtitle>Поисковые запросы Яндекса по страницам сайта</template>
      <template #actions>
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
    </PagesCabinetUiLayoutPageTitle>

    <div class="analytics-page__content">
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
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAnalyticsPages } from './composables/useAnalyticsPages'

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
