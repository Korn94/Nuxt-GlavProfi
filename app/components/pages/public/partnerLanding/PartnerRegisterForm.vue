<!-- app/components/pages/public/partnerLanding/PartnerRegisterForm.vue -->
<!--
  Форма самостоятельной регистрации партнёра (роль 'partner').
  Используется в двух местах:
  - модалка «Стать партнёром» на лендинге /partner (variant="modal");
  - отдельная страница /partner/register (variant="page").
  Поля: логин, пароль (+ повтор), телефон для связи (обязателен).
  После успеха — авто-вход и переход в /cabinet/partner (см. usePartnerRegistration).
-->
<template>
  <div class="prf" :class="`prf--${variant}`">
    <!-- Успех: показывается кратко, пока выполняется авто-вход -->
    <div v-if="isSubmitted" class="prf__done">
      <div class="prf__done-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </div>
      <h2 class="prf__done-title">Кабинет создан.</h2>
      <p class="prf__done-text">
        Входим в личный кабинет партнёра… Если переход не произошёл —
        <NuxtLink :to="PARTNER_LOGIN_PATH">войдите вручную</NuxtLink>.
      </p>
    </div>

    <form v-else class="prf__form" novalidate @submit.prevent="submit">
      <div class="prf__field">
        <label class="prf__label" for="partner-register-login">Логин</label>
        <input
          id="partner-register-login"
          v-model="form.login"
          type="text"
          name="login"
          autocomplete="username"
          placeholder="Например, ivanov"
          :class="{ 'prf__input--error': errors.login }"
          @input="errors.login = ''"
        />
        <span v-if="errors.login" class="prf__error">{{ errors.login }}</span>
      </div>

      <div class="prf__field">
        <label class="prf__label" for="partner-register-password">Пароль</label>
        <input
          id="partner-register-password"
          v-model="form.password"
          type="password"
          name="password"
          autocomplete="new-password"
          placeholder="Минимум 6 символов"
          :class="{ 'prf__input--error': errors.password }"
          @input="errors.password = ''"
        />
        <span v-if="errors.password" class="prf__error">{{ errors.password }}</span>
      </div>

      <div class="prf__field">
        <label class="prf__label" for="partner-register-password2">Повторите пароль</label>
        <input
          id="partner-register-password2"
          v-model="form.passwordConfirm"
          type="password"
          name="passwordConfirm"
          autocomplete="new-password"
          placeholder="Ещё раз тот же пароль"
          :class="{ 'prf__input--error': errors.passwordConfirm }"
          @input="errors.passwordConfirm = ''"
        />
        <span v-if="errors.passwordConfirm" class="prf__error">{{ errors.passwordConfirm }}</span>
      </div>

      <div class="prf__field">
        <label class="prf__label" for="partner-register-phone">Телефон для связи</label>
        <input
          id="partner-register-phone"
          v-model="form.phone"
          v-phone-format
          type="tel"
          name="phone"
          autocomplete="tel"
          placeholder="+7 (___) ___-__-__"
          :class="{ 'prf__input--error': errors.phone }"
          @input="errors.phone = ''"
        />
        <span v-if="errors.phone" class="prf__error">{{ errors.phone }}</span>
      </div>

      <button class="prf__submit" type="submit" :disabled="isSubmitting">
        {{ isSubmitting ? 'Создаём кабинет...' : 'Зарегистрироваться' }}
      </button>

      <div class="prf__small">
        Нажимая кнопку, вы соглашаетесь на обработку персональных данных в соответствии с
        <NuxtLink to="/privacy-policy">политикой конфиденциальности</NuxtLink>.
      </div>

      <div class="prf__login-hint">
        Уже есть кабинет?
        <NuxtLink :to="PARTNER_LOGIN_PATH">Войти</NuxtLink>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { usePartnerRegistration, PARTNER_LOGIN_PATH } from '~/composables/usePartnerRegistration'

const props = withDefaults(
  defineProps<{
    /** modal — внутри модального окна, page — на отдельной странице */
    variant?: 'modal' | 'page'
  }>(),
  { variant: 'modal' }
)

const { isSubmitted, isSubmitting, form, errors, submit, reset } = usePartnerRegistration()

// Состояние синглтонное (общее для модалки и страницы): на странице при каждом
// заходе показываем чистую форму, а не «Кабинет создан» от прошлой регистрации.
onMounted(() => {
  if (props.variant === 'page') reset()
})
</script>

<style lang="scss" scoped>
$accent: #4dd6ff;
$accent-2: #22bdf0;
$ink: #0f1114;
$line: #d5d9db;
$dark: #171a1c;

.prf {
  font-family: 'Rubik', sans-serif;
}

.prf__form {
  display: grid;
  gap: 14px;
  margin-top: 22px;

  &--page { margin-top: 0; }
}

.prf__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prf__label {
  font-size: 12.5px;
  font-weight: 700;
  color: #555;
  letter-spacing: 0.01em;
}

.prf__form input {
  width: 100%;
  border: 1px solid $line;
  border-radius: 10px;
  padding: 14px 16px;
  font: inherit;
  font-size: 15px;
  outline: none;
  background: transparent;
  color: $ink;
  transition: border-color 0.2s;

  &::placeholder { color: #9aa0a4; }
  &:focus { border-color: $accent; }
}

.prf__form .prf__input--error {
  border-color: #e5484d;
}

.prf__error {
  font-size: 12px;
  color: #d93a3f;
  line-height: 1.35;
}

.prf__submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 12px;
  padding: 15px 24px;
  font-family: inherit;
  font-weight: 800;
  font-size: 15px;
  cursor: pointer;
  background: $dark;
  color: #fff;
  margin-top: 2px;
  transition: transform 0.18s ease, box-shadow 0.18s ease, opacity 0.18s ease;

  &:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.prf__small {
  font-size: 12px;
  color: #888;
  line-height: 1.5;
  text-align: left;

  a {
    color: #1fb3e0;
    text-decoration: underline;
  }
}

.prf__login-hint {
  font-size: 13.5px;
  color: #666;
  line-height: 1.4;

  a {
    color: $ink;
    font-weight: 700;
    text-decoration: underline;
    text-decoration-color: $accent;
    text-underline-offset: 3px;
  }
}

// ── Успех ──
.prf__done {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 0 4px;
}

.prf__done-icon {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(77, 214, 255, 0.16);
  color: #0a1a22;

  svg { width: 22px; height: 22px; }
}

.prf__done-title {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: $ink;
  line-height: 1.15;
}

.prf__done-text {
  margin: 0;
  font-size: 14.5px;
  color: #666;
  line-height: 1.55;

  a {
    color: #1fb3e0;
    text-decoration: underline;
  }
}

@media (max-width: 480px) {
  .prf__form { gap: 12px; margin-top: 18px; }
  .prf__form input { padding: 12px 14px; font-size: 14px; }
  .prf__submit { padding: 14px 20px; font-size: 14px; }
}
</style>
