<!-- app/pages/partner/index.vue -->
<!--
  Публичный лендинг партнёрской программы.
  Лежит в папке partner/ вместе с register.vue: Nuxt считает partner.vue
  родительским маршрутом для partner/register.vue, и дочерняя страница
  не рендерилась бы без <NuxtPage /> в родителе.
-->
<template>
  <PartnerLanding />
</template>

<script setup lang="ts">
import PartnerLanding from '~/components/pages/public/partnerLanding/index.vue'

definePageMeta({
  layout: 'header',
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'ГлавПрофи — зарабатывайте на ремонте клиентов',
})
</script>