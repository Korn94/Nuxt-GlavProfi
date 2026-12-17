<!-- app/pages/offers/priokskiy-csm-tehnicheskie.vue -->
<template>
  <KpPage :offer="offer" />
</template>

<script setup lang="ts">
import KpPage from '~/components/pages/public/offers/kp/KpPage.vue'
import offer from '~/components/pages/public/offers/data/priokskiy-csm-tehnicheskie'

definePageMeta({
  layout: 'header',
})

useSeoMeta({
  title: 'Коммерческое предложение — отделка технических помещений ФБУ «Приокский ЦСМ»',
  description: 'Смета на демонтажные и отделочные работы, металлоконструкции, материалы и логистику для технических помещений (88,13 м²) с тремя вариантами пола: плитка, ламинат, линолеум.',
  robots: 'noindex, nofollow',
})
</script>
