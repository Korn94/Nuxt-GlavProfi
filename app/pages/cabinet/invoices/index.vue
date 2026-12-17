<!-- app/pages/cabinet/invoices/index.vue -->
<!-- Список счетов на оплату (модуль «Счета»). Доступ только администраторам. -->
<template>
  <PagesCabinetInvoicesList />
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin'],
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'CRM — Счета',
})
</script>
