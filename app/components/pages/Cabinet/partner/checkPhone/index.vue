<!-- app/components/pages/Cabinet/partner/checkPhone/index.vue -->
<template>
  <div class="pcp">
    <header class="pcp-head">
      <h1 class="pcp-head__title">Проверить клиента</h1>
      <p class="pcp-head__sub">
        Введите полный номер телефона клиента, чтобы узнать, не передан ли он нам ранее.
        Ответ появится только после ввода полного номера.
      </p>
    </header>

    <section class="pcp-card">
      <form class="pcp-form" @submit.prevent="check">
        <label class="pcp-form__label" for="check-phone">Номер телефона клиента</label>
        <div class="pcp-form__row">
          <input
            id="check-phone"
            v-model="phone"
            v-phone-format
            type="tel"
            class="pcp-form__input"
            :class="{ 'pcp-form__input--error': error }"
            placeholder="+7 (900) 000-00-00"
            autocomplete="off"
            @input="resetResult"
          />
          <button type="submit" class="pcp-form__btn" :disabled="!isComplete || isChecking">
            <span v-if="isChecking" class="pcp-spinner" />
            <span v-else>Проверить</span>
          </button>
        </div>
        <p class="pcp-form__hint">Номер вводится полностью — мы не показываем чужие номера.</p>
        <p v-if="error" class="pcp-form__error">{{ error }}</p>
      </form>

      <div v-if="result === 'found'" class="pcp-result pcp-result--found">
        <Icon name="mdi:alert-circle-outline" size="24" class="pcp-result__icon" />
        <div class="pcp-result__body">
          <b>Номер уже есть в базе</b>
          <span>Этот клиент уже передан в ГлавПрофи. Повторная передача невозможна.</span>
        </div>
      </div>

      <div v-else-if="result === 'free'" class="pcp-result pcp-result--free">
        <Icon name="mdi:check-circle-outline" size="24" class="pcp-result__icon" />
        <div class="pcp-result__body">
          <b>Номер свободен</b>
          <span>Такого номера в базе нет — можно передать клиента.</span>
          <NuxtLink
            :to="{ path: '/cabinet/partner/new-lead', query: { phone } }"
            class="pcp-result__cta"
          >
            Передать этого клиента
            <Icon name="mdi:arrow-right" size="14" />
          </NuxtLink>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { navigateTo } from 'nuxt/app'
import { useAuthStore } from 'stores/auth'
import { usePartnerPhoneCheck } from '~/composables/usePartnerPhoneCheck'
import { isCompleteRuPhone } from 'shared/utils/phone'

const authStore = useAuthStore()

const phone = ref('')

// Проверка номера — общая логика с формой «Передать клиента»
const { status, errorMessage, check: checkPhone, reset: resetCheck } = usePartnerPhoneCheck()

const result = computed<'found' | 'free' | null>(() =>
  status.value === 'found' || status.value === 'free' ? status.value : null
)
const isChecking = computed(() => status.value === 'checking')
const error = computed(() => (status.value === 'error' ? errorMessage.value : ''))
const isComplete = computed(() => isCompleteRuPhone(phone.value))

function resetResult() {
  resetCheck()
}

async function check() {
  if (!isComplete.value || isChecking.value) return
  await checkPhone(phone.value)
}

onMounted(async () => {
  if (authStore.isChecking) {
    await authStore.init().catch(() => {})
  }
  if (authStore.user?.role !== 'partner') {
    await navigateTo('/cabinet')
  }
})
</script>

<style lang="scss" scoped>
// Цвета — только из токенов темы кабинета партнёра
// (app/assets/styles/partner-theme.scss): светлая = как было, тёмная = как в админке.
.pcp {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.pcp-head {
  &__title {
    margin: 0;
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--pc-ink);
  }

  &__sub {
    margin: 8px 0 0;
    font-size: 14px;
    color: var(--pc-muted);
    max-width: 560px;
    line-height: 1.6;
  }
}

.pcp-card {
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: 18px;
  padding: 24px;
  box-shadow: var(--pc-shadow);
}

.pcp-form {
  &__label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: var(--pc-ink);
    margin-bottom: 8px;
  }

  &__row {
    display: flex;
    gap: 10px;
    align-items: stretch;
    flex-wrap: wrap;
  }

  &__input {
    flex: 1 1 260px;
    padding: 13px 15px;
    border: 1px solid var(--pc-border-input);
    border-radius: 11px;
    font: inherit;
    font-size: 16px;
    color: var(--pc-ink);
    background: var(--pc-input-bg);
    transition: border-color 0.15s ease, box-shadow 0.15s ease;

    &::placeholder { color: var(--pc-placeholder); }

    &:focus {
      outline: none;
      border-color: var(--pc-accent);
      box-shadow: 0 0 0 3px var(--pc-accent-ring);
    }

    &--error { border-color: var(--pc-danger); }
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 130px;
    padding: 13px 22px;
    border-radius: 11px;
    border: 0;
    background: var(--pc-btn-primary-bg);
    color: var(--pc-btn-primary-text);
    font: inherit;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    transition: transform 0.15s ease, opacity 0.15s ease;

    &:hover:not(:disabled) { transform: translateY(-1px); }
    &:disabled { opacity: 0.45; cursor: not-allowed; }
  }

  &__hint { margin: 10px 0 0; font-size: 12px; color: var(--pc-muted); }
  &__error { margin: 10px 0 0; font-size: 13px; color: var(--pc-danger); }
}

.pcp-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  border-radius: 50%;
  animation: pcp-spin 0.7s linear infinite;
}

@keyframes pcp-spin {
  to { transform: rotate(360deg); }
}

.pcp-result {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-top: 20px;
  padding: 16px 18px;
  border-radius: 13px;
  border: 1px solid;

  &__icon { flex-shrink: 0; margin-top: 1px; }

  &__body {
    b { display: block; font-size: 15px; font-weight: 700; }
    span { font-size: 13px; line-height: 1.5; }
  }

  &__cta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    padding: 9px 14px;
    border-radius: 9px;
    background: var(--pc-btn-primary-bg);
    color: var(--pc-btn-primary-text);
    text-decoration: none;
    font-size: 13px;
    font-weight: 700;
    transition: transform 0.15s ease, opacity 0.15s ease;

    &:hover { transform: translateY(-1px); color: var(--pc-btn-primary-text); opacity: 0.92; }
  }

  &--found {
    background: var(--pc-danger-bg);
    border-color: var(--pc-danger-border);
    color: var(--pc-danger-text);

    .pcp-result__icon { color: var(--pc-danger); }
  }

  &--free {
    background: var(--pc-success-bg);
    border-color: var(--pc-success-border);
    color: var(--pc-success-text);

    .pcp-result__icon { color: var(--pc-success); }
  }
}

@media (max-width: 640px) {
  .pcp-head__title { font-size: 24px; }
  .pcp-form__btn { width: 100%; }
}
</style>
