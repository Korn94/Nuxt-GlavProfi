<!-- app/pages/cabinet/notifications.vue -->
<!-- 🔔 Центр уведомлений кабинета: все уведомления и по категориям (вкладки) -->
<template>
  <PagesCabinetNotifications />
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth'],
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'CRM — Уведомления',
})
</script>
