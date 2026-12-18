<!-- app/pages/cabinet/invoices/new.vue -->
<!-- Создание нового счёта на оплату (модуль «Счета»). -->
<!--
  Поддерживает открытие из карточки объекта:
  /cabinet/invoices/new?objectId=123&returnTo=/cabinet/objects/123?tab=documents
  — редактор подставит объект, синхронизацию, ИНН организации и договор.
-->
<template>
  <PagesCabinetInvoicesEditor
    :invoice-id="null"
    :initial-object-id="initialObjectId"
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
  title: 'CRM — Новый счёт',
})

const route = useRoute()

const initialObjectId = computed(() => {
  const id = Number(route.query.objectId)
  return Number.isInteger(id) && id > 0 ? id : null
})

/** Куда вернуться после сохранения (только внутренние пути кабинета) */
const returnTo = computed(() => {
  const value = route.query.returnTo
  return typeof value === 'string' && value.startsWith('/cabinet/') ? value : null
})
</script>
