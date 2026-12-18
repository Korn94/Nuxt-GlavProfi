<!-- app/pages/cabinet/invoices/[id].vue -->
<!-- Редактирование счёта на оплату (модуль «Счета»). -->
<template>
  <PagesCabinetInvoicesEditor
    v-if="invoiceId"
    :key="invoiceId"
    :invoice-id="invoiceId"
    :return-to="returnTo"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

definePageMeta({
  layout: 'cabinet',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin'],
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'CRM — Счёт',
})

const route = useRoute()
const invoiceId = computed(() => {
  const id = Number(route.params.id)
  return Number.isFinite(id) && id > 0 ? id : null
})

/** Куда вернуться (например, карточка объекта) — только внутренние пути кабинета */
const returnTo = computed(() => {
  const value = route.query.returnTo
  return typeof value === 'string' && value.startsWith('/cabinet/') ? value : null
})
</script>
