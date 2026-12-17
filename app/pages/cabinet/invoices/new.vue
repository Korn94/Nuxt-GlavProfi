<!-- app/pages/cabinet/invoices/new.vue -->
<!-- Создание нового счёта на оплату (модуль «Счета»). -->
<template>
  <PagesCabinetInvoicesEditor :invoice-id="null" />
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin'],
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'CRM — Новый счёт',
})
</script>
