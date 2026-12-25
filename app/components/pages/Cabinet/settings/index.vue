<!-- app/components/pages/Cabinet/settings/index.vue -->
<template>
  <div class="settings-shell">
    <!-- ============================================
         ОБЩИЙ ЗАГОЛОВОК РАЗДЕЛА + ПЕРЕКЛЮЧАТЕЛЬ ПОДРАЗДЕЛОВ
         ============================================ -->
    <header class="settings-shell__header">
      <PagesCabinetUiLayoutPageTitle
        title="Настройки"
        :subtitle="activeSection?.subtitle"
        icon="mdi:cog"
      />
      <PagesCabinetSettingsSharedSectionTabs />
    </header>

    <!-- ============================================
         КОНТЕНТ АКТИВНОГО ПОДРАЗДЕЛА
         ============================================ -->
    <NuxtPage />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { SETTINGS_SECTIONS } from 'shared/constants/settingsSections'

const route = useRoute()

/**
 * Активный раздел — по префиксу пути.
 * Используется для подзаголовка в общем заголовке «Настройки».
 */
const activeSection = computed(() =>
  SETTINGS_SECTIONS.find(section =>
    route.path === section.to || route.path.startsWith(`${section.to}/`)
  ) ?? SETTINGS_SECTIONS[0]
)
</script>

<style lang="scss" scoped>
.settings-shell {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background: var(--crm-bg-base);

  // Заголовок + табы — один общий sticky-блок (высота заголовка PageTitle 52px
  // на мобиле учитывается mobile-header'ом: top = 52px).
  &__header {
    position: sticky;
    top: 0;
    z-index: 10;
    background: var(--crm-bg-surface);
    // Линия по нижней границе шапки — отделяет её от контента подраздела
    border-bottom: 1px solid var(--crm-border);
    flex-shrink: 0;

    @media (max-width: 767.98px) {
      top: 52px;
    }

    // Внутри общего sticky-блока PageTitle не «прилипает» сам по себе.
    // Свою border-bottom НЕ убираем — она служит разделителем
    // между блоком заголовка и табами (кнопками).
    :deep(.page-title) {
      position: static;
    }
  }
}
</style>
