<!-- app/layouts/default.vue -->
<template>
  <div>
    <LayoutHeader />
    <NuxtPage />
    <LayoutFooter />
    <!-- ❄️ Временный зимний декор. Удаление: эта строка + папка app/components/ui/Snowfall -->
    <UiSnowfall />
    <UiScrollToTop />
  </div>
</template>