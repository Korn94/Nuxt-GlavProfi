<!-- app/pages/cabinet/settings/personal.vue -->
<template>
  <PagesCabinetSettingsPersonal />
</template>

<script setup lang="ts">
import { useHead } from 'nuxt/app'

// ============================================
// МЕТАДАННЫЕ СТРАНИЦЫ
// ============================================
// Доступна всем авторизованным (личные настройки не требуют прав раздела
// «Настройки» — там матрица доступа, проверяемая отдельно)
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth'],
})

// ============================================
// SEO
// ============================================
useHead({
  title: 'CRM — Личные настройки',
})
</script>
