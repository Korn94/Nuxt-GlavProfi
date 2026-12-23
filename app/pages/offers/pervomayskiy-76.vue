<!-- app/pages/offers/pervomayskiy-76.vue -->
<template>
  <KpPage :offer="offer" />
</template>

<script setup lang="ts">
import KpPage from '~/components/pages/public/offers/kp/KpPage.vue'
import offer from '~/components/pages/public/offers/data/pervomayskiy-76'

definePageMeta({
  layout: 'header',
})

useSeoMeta({
  title: 'Коммерческое предложение — ремонт помещения, Первомайский проспект, 76',
  description: 'Варианты ремонта помещения 54,32 м²: стены, пол, потолок, сантехника, электрика. Предварительный расчёт по аналогам.',
  robots: 'noindex, nofollow',
})
</script>
