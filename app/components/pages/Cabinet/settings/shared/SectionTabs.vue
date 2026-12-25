<!-- app/components/pages/Cabinet/settings/shared/SectionTabs.vue -->
<template>
  <nav class="settings-tabs" aria-label="Разделы настроек">
    <NuxtLink
      v-for="section in visibleSections"
      :key="section.id"
      :to="section.to"
      class="settings-tab"
      :class="{ 'settings-tab--active': isActive(section) }"
    >
      <Icon :name="section.icon" size="16" />
      <span>{{ section.label }}</span>
    </NuxtLink>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { SETTINGS_SECTIONS, type SettingsSection } from 'shared/constants/settingsSections'
import { usePermissions } from '~/composables/usePermissions'

const route = useRoute()
const { can, isReady } = usePermissions()

/**
 * Видимые разделы.
 * - alwaysShow — без проверки прав (личные настройки);
 * - иначе — по праву can(page, action), пока права не загружены — скрыт
 *   (как пункты меню в crm.vue: до готовности прав не показываем).
 */
const visibleSections = computed<SettingsSection[]>(() =>
  SETTINGS_SECTIONS.filter((section) => {
    if (section.alwaysShow || !section.page) return true
    if (!isReady.value) return false
    return can(section.page, section.action ?? 'view')
  })
)

function isActive(section: SettingsSection): boolean {
  return route.path === section.to || route.path.startsWith(`${section.to}/`)
}
</script>

<style lang="scss" scoped>
.settings-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 10px 24px;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }

  @media (max-width: 767.98px) {
    padding: 10px 16px;
  }
}

.settings-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-md);
  background: transparent;
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-sm);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: var(--crm-transition);

  &:hover {
    background: var(--crm-bg-elevated);
    color: var(--crm-text-primary);
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
    color: var(--crm-accent);

    &:hover {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }
  }
}
</style>
