<!-- app/pages/cabinet/analytics/page.vue -->
<!--
  📈 Аналитика конкретной страницы: /cabinet/analytics/page?path=/prices/ofisy
  Путь страницы передаётся в query (в нём есть слэши). Только для admin.
-->
<template>
  <PagesCabinetAnalyticsPageDetails :path="path" />
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin']
})

const route = useRoute()
const path = computed(() => {
  const value = Array.isArray(route.query.path) ? route.query.path[0] : route.query.path
  return typeof value === 'string' ? value : ''
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'CRM — Аналитика страницы',
})
</script>
