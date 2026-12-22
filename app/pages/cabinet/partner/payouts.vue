<!-- app/pages/cabinet/partner/payouts.vue -->
<template>
  <div class="stub">
    <header class="stub-head">
      <h1 class="stub-head__title">Выплаты</h1>
      <p class="stub-head__sub">Раздел в разработке</p>
    </header>

    <section class="stub-card">
      <Icon name="mdi:wallet-outline" size="40" />
      <p>Здесь скоро появятся данные о ваших партнёрских выплатах и истории начислений.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { navigateTo } from 'nuxt/app'
import { useAuthStore } from 'stores/auth'

definePageMeta({
  layout: 'partner',
  middleware: ['auth'],
})

const authStore = useAuthStore()

onMounted(async () => {
  if (authStore.isChecking) {
    await authStore.init().catch(() => {})
  }
  if (authStore.user?.role !== 'partner') {
    await navigateTo('/cabinet')
  }
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'ГлавПрофи — выплаты партнёру',
})
</script>

<style lang="scss" scoped>
// Цвета — только из токенов темы кабинета партнёра
// (app/assets/styles/partner-theme.scss): светлая = как было, тёмная = как в админке.
.stub {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.stub-head {
  &__title {
    margin: 0;
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--pc-ink);
  }

  &__sub {
    margin: 6px 0 0;
    font-size: 14px;
    color: var(--pc-muted);
  }
}

.stub-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 56px 24px;
  text-align: center;
  background: var(--pc-surface);
  border: 1px dashed var(--pc-border-dashed);
  border-radius: 18px;
  color: var(--pc-muted);
  box-shadow: var(--pc-shadow);

  .icon { color: var(--pc-accent); }

  p {
    margin: 0;
    font-size: 14px;
    max-width: 380px;
    line-height: 1.6;
  }
}
</style>
