<!-- app/components/pages/public/partnerLanding/index.vue -->
<template>
  <div class="partner">
    <PartnerHero />
    <PartnerValue />
    <PartnerCalculator />
    <PartnerClosing />
  </div>
</template>

<script setup lang="ts">
import PartnerHero from './PartnerHero.vue'
import PartnerValue from './PartnerValue.vue'
import PartnerCalculator from './PartnerCalculator.vue'
import PartnerClosing from './PartnerClosing.vue'
import { usePartnerEndPopup } from './composables/usePartnerEndPopup'

// Автопопап: окно регистрации, когда посетитель долистал лендинг до конца
usePartnerEndPopup()
</script>

<style lang="scss" scoped>
$bg: #f4f5f3;
$ink: #0f1114;

.partner {
  min-height: 100vh;
  background: $bg;
  color: $ink;
  font-family: 'Rubik', sans-serif;
  line-height: 1.45;
  overflow-x: hidden;

  // На мобильных/планшетах снизу фиксированная панель навигации сайта
  // (z-index: 300) — оставляем под неё место, чтобы футер не прятался за панелью.
  @media (max-width: 840px) {
    padding-bottom: calc(84px + env(safe-area-inset-bottom, 0px));
  }
}
</style>