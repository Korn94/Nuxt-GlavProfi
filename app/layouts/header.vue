<!-- app/layouts/header.vue -->
<!--
  Layout публичных страниц без подвала: только шапка сайта.
  Используется коммерческими предложениями (/offers/*) и лендингом /partner.
  Печатные формы (например, счёт на оплату) используют пустой layout `empy`.
-->
<template>
  <div>
    <LayoutHeader />
    <NuxtPage />
    <UiScrollToTop />
  </div>
</template>