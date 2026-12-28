<!-- app/pages/cabinet/boards/index.vue -->
<!--
  📋 Раздел «Доски задач» (v2). Вся разметка и логика — в
  app/components/pages/Cabinet/Boards/ (корневой компонент PagesCabinetBoards).
  Состояние навигации — в URL: ?folder=<id>&board=<id>.
-->
<template>
  <div class="boards-page-container">
    <BoardsIndex />
  </div>
</template>

<script setup lang="ts">
import BoardsIndex from '~/components/pages/Cabinet/Boards/index.vue'

definePageMeta({
  layout: 'cabinet',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin', 'manager', 'foreman', 'master', 'worker'],
  title: 'Доски задач',
  description: 'Управление досками задач и папками'
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'CRM — Доски задач'
})
</script>

<style scoped lang="scss">
.boards-page-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--crm-bg-base);
}
</style>
