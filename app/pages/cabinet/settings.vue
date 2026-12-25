<!-- app/pages/cabinet/settings.vue -->
<template>
  <PagesCabinetSettings />
</template>

<script setup lang="ts">
// ============================================
// МЕТАДАННЫЕ РАЗДЕЛА
// ============================================
// Родительский маршрут раздела настроек: общий заголовок «Настройки» +
// переключатель подразделов (личные настройки, права доступа, ...).
// Дочерние страницы: /cabinet/settings/personal, /cabinet/settings/permissions
// Состав разделов — shared/constants/settingsSections.ts
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth'],
})
</script>
