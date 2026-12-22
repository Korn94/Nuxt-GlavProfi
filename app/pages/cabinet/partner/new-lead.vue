<!-- app/pages/cabinet/partner/new-lead.vue -->
<template>
  <PartnerNewLead />
</template>

<script setup lang="ts">
import PartnerNewLead from '~/components/pages/Cabinet/partner/newLead/index.vue'

definePageMeta({
  layout: 'partner',
  middleware: ['auth'],
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'ГлавПрофи — передать клиента',
})
</script>
