<!-- app/pages/cabinet/analytics/index.vue -->
<!--
  📊 Аналитика: список публичных страниц и сбор статистики поисковых запросов
  из Яндекс Вебмастера. Только для admin.
  Вся разметка/логика — в app/components/pages/Cabinet/Analytics/.
-->
<template>
  <PagesCabinetAnalytics />
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin']
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'CRM — Аналитика',
})
</script>
