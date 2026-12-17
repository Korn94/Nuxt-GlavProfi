<!-- app/layouts/empy.vue -->
<!--
  Пустой layout: без шапки и подвала.
  Используется печатными формами (например, /cabinet/invoices/print/[id]).
  Публичные страницы без подвала (КП, /partner) — см. app/layouts/header.vue.
-->
<template>
  <div>
    <NuxtPage />
    <UiScrollToTop />
  </div>
</template>