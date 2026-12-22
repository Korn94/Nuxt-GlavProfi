<!-- app/components/pages/Cabinet/login.vue -->
<!--
  Страница входа в CRM-систему «ГлавПрофи».
  Тёмная glass-карточка на фоне /main/login2.jpg: слева — бренд-панель, справа — форма входа.
  Логика не менялась: isMounted-флаг (SSR/hydration-паритет кнопки), authStore.login(),
  редирект на route.query.redirect || '/cabinet', вывод authStore.error.
-->
<template>
  <div class="login-page">
    <!-- Фон: webp-варианты 480/960/1600 из манифеста responsiveImage.ts -->
    <div class="login-page__bg" aria-hidden="true">
      <img
        class="login-page__bg-image"
        v-bind="responsiveImageAttrs('/main/login2.jpg', { sizes: '100vw' })"
        alt=""
        fetchpriority="high"
        decoding="async"
      />
      <div class="login-page__bg-overlay" />
    </div>

    <div class="login-page__content">
      <section class="login-card" aria-label="Вход в личный кабинет">
        <!-- Левая колонка: бренд -->
        <div class="login-brand">
          <NuxtLink to="/" class="login-brand__logo" aria-label="ГлавПрофи — на главную">
            <span class="login-brand__logo-text"><span>Г</span>лав<span>П</span>рофи</span>
          </NuxtLink>

          <div class="login-brand__kicker">
            <span class="login-brand__dot" aria-hidden="true" />
            CRM-система
          </div>

          <h1 class="login-brand__title">
            Личный кабинет <span>ГлавПрофи</span>
          </h1>

          <p class="login-brand__lead">
            Объекты, сметы, договоры и партнёрская программа — в одном рабочем пространстве.
          </p>

          <ul class="login-brand__features">
            <li class="login-brand__feature">
              <span class="login-brand__feature-icon">
                <Icon name="mdi:office-building-outline" size="20" />
              </span>
              <div class="login-brand__feature-body">
                <p class="login-brand__feature-title">Объекты и задачи</p>
                <p class="login-brand__feature-text">Ход работ, материалы и сроки на одной доске</p>
              </div>
            </li>
            <li class="login-brand__feature">
              <span class="login-brand__feature-icon">
                <Icon name="mdi:calculator-variant-outline" size="20" />
              </span>
              <div class="login-brand__feature-body">
                <p class="login-brand__feature-title">Сметы и документы</p>
                <p class="login-brand__feature-text">Расчёт стоимости, коммерческие предложения и счета</p>
              </div>
            </li>
            <li class="login-brand__feature">
              <span class="login-brand__feature-icon">
                <Icon name="mdi:account-group-outline" size="20" />
              </span>
              <div class="login-brand__feature-body">
                <p class="login-brand__feature-title">Партнёры и сделки</p>
                <p class="login-brand__feature-text">Заявки, этапы и выплаты вознаграждений</p>
              </div>
            </li>
          </ul>

          <p class="login-brand__footnote">
            © ГлавПрофи · Ремонт коммерческих помещений · Рязань
          </p>
        </div>

        <!-- Правая колонка: форма входа -->
        <div class="login-form-panel">
          <div class="login-form-panel__head">
            <div class="login-form-panel__eyebrow">Вход</div>
            <h2 class="login-form-panel__title">Вход в систему</h2>
            <p class="login-form-panel__subtitle">
              Введите логин или номер телефона и пароль
            </p>
          </div>

          <form class="login-form" novalidate @submit.prevent="handleLogin">
            <!-- Поле логина (можно ввести логин или номер телефона) -->
            <div class="login-field">
              <label class="login-field__label" for="login-identifier">Логин или телефон</label>
              <div class="login-field__control">
                <Icon name="mdi:account-outline" class="login-field__icon" size="20" />
                <input
                  id="login-identifier"
                  v-model="login"
                  class="login-field__input"
                  type="text"
                  name="login"
                  autocomplete="username"
                  autocapitalize="none"
                  spellcheck="false"
                  placeholder="Логин или номер телефона"
                  required
                />
              </div>
            </div>

            <!-- Поле пароля -->
            <div class="login-field">
              <label class="login-field__label" for="login-password">Пароль</label>
              <div class="login-field__control">
                <Icon name="mdi:lock-outline" class="login-field__icon" size="20" />
                <input
                  id="login-password"
                  v-model="password"
                  class="login-field__input login-field__input--password"
                  :type="showPassword ? 'text' : 'password'"
                  name="password"
                  autocomplete="current-password"
                  placeholder="Ваш пароль"
                  required
                />
                <button
                  type="button"
                  class="login-field__toggle"
                  :aria-label="showPassword ? 'Скрыть пароль' : 'Показать пароль'"
                  :aria-pressed="showPassword"
                  @click="togglePasswordVisibility"
                >
                  <Icon :name="showPassword ? 'mdi:eye-off-outline' : 'mdi:eye-outline'" size="20" />
                </button>
              </div>
            </div>

            <!-- Сообщение об ошибке -->
            <p v-if="authStore.error" class="login-form__error" role="alert">
              <Icon name="mdi:alert-circle-outline" class="login-form__error-icon" size="18" />
              <span>{{ authStore.error }}</span>
            </p>

            <!-- Кнопка входа — ui-компонент UiButtonsPrimary (variant="blue"):
                 градиент бренда, блик и спиннер в состоянии loading — из коробки.
                 ✅ isMounted гарантирует: SSR и hydrate рендерят одинаково -->
            <UiButtonsPrimary
              class="login-form__submit"
              type="submit"
              variant="blue"
              size="md"
              icon=""
              full-width
              :text="isMounted && authStore.isChecking ? 'Вход...' : 'Войти'"
              :disabled="isButtonDisabled"
              :loading="isButtonDisabled"
            />

            <!-- Кнопка «Назад»: возвращает на страницу, с которой пришёл пользователь
                 (при прямом заходе на /login истории нет — уводит на главную) -->
            <button type="button" class="login-form__back" @click="goBack">
              <Icon name="mdi:arrow-left" size="16" />
              Назад
            </button>
          </form>

          <p class="login-form-panel__hint">
            <Icon name="mdi:information-outline" class="login-form-panel__hint-icon" size="16" />
            Войти можно по логину или номеру телефона
          </p>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from 'stores/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const login = ref('')
const password = ref('')
const showPassword = ref(false)

/**
 * ✅ Флаг монтирования компонента.
 *
 * Нужен для предотвращения Hydration Mismatch:
 * - SSR: isMounted = false → рендерится "Войти" (не disabled)
 * - Клиент (hydrate): isMounted = false → совпадает с SSR
 * - Клиент (mounted): isMounted = true → реагируем на isChecking
 */
const isMounted = ref(false)

/**
 * Кнопка disabled только на клиенте во время проверки.
 * На SSR — всегда false, чтобы сервер и клиент рендерили одинаково.
 */
const isButtonDisabled = computed(() => {
  if (!isMounted.value) return false
  return authStore.isChecking
})

onMounted(() => {
  isMounted.value = true
})

async function handleLogin() {
  if (authStore.isChecking) return

  try {
    await authStore.login({
      login: login.value,
      password: password.value
    })

    const redirect = (route.query.redirect) || '/cabinet'
    await router.push(redirect)
  } catch (error) {
    console.error('Ошибка при входе:', error)
  }
}

function togglePasswordVisibility() {
  showPassword.value = !showPassword.value
}

/**
 * Возврат на страницу, с которой пришёл пользователь.
 *
 * Если в истории браузера есть предыдущая страница — шагаем назад
 * (тот же приём, что на /access-denied). При прямом заходе на /login
 * (закладка, ссылка из мессенджера — истории нет) уводим на главную.
 */
function goBack() {
  if (process.client && window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}
</script>

<style lang="scss" scoped>
// ── Палитра страницы входа (тёмная тема CRM + бренд) ────────────────
$lp-bg: #0b0d12;
$lp-surface: rgba(19, 22, 30, 0.74);
$lp-ink: #eef2f7;
$lp-muted: #9aa0b8;
$lp-accent: #00c3f5;
$lp-accent-2: #4dd6ff;
$lp-line: rgba(255, 255, 255, 0.08);
$lp-danger: #f25f5c;

.login-page {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: 40px 24px;
  overflow: hidden;
  isolation: isolate;
  background: $lp-bg;
  color: $lp-ink;
  font-family: 'Rubik', sans-serif;
}

// ── Фон: фото в лесу + тёмная вуаль и голубое свечение бренда ────────
.login-page__bg {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  background: $lp-bg;
}

.login-page__bg-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  transform: scale(1.04);
  filter: saturate(0.85) contrast(1.05);
}

.login-page__bg-overlay {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(70% 80% at 12% 15%, rgba(0, 195, 245, 0.18) 0%, transparent 60%),
    radial-gradient(60% 70% at 88% 88%, rgba(0, 195, 245, 0.1) 0%, transparent 65%),
    linear-gradient(180deg, rgba(8, 10, 15, 0.74) 0%, rgba(8, 10, 15, 0.88) 100%);

  // Тонкая сетка — глубина фона, растворяется к краям
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
    background-size: 64px 64px;
    -webkit-mask-image: radial-gradient(70% 60% at 50% 40%, #000 0%, transparent 78%);
    mask-image: radial-gradient(70% 60% at 50% 40%, #000 0%, transparent 78%);
  }
}

.login-page__content {
  display: flex;
  justify-content: center;
  width: 100%;
}

// ── Карточка: две колонки (бренд + форма) ───────────────────────────
.login-card {
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  width: 100%;
  max-width: 1040px;
  overflow: hidden;
  border: 1px solid $lp-line;
  border-radius: 24px;
  // Фон и blur — у колонок по отдельности: левая прозрачнее (фото просвечивает),
  // правая — плотное тёмное стекло под форму
  background: transparent;
  box-shadow:
    0 40px 100px rgba(0, 0, 0, 0.55),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
  animation: login-card-in 0.55s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

@keyframes login-card-in {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

// ── Левая колонка: бренд ────────────────────────────────────────────
.login-brand {
  display: flex;
  flex-direction: column;
  padding: 44px 42px;
  border-right: 1px solid $lp-line;
  // Максимально прозрачная колонка: лёгкая тёмная вуаль для читаемости текста
  // и слабый blur (у формы — 18px), поэтому фото из-под карточки просвечивает
  background:
    radial-gradient(90% 70% at 0% 0%, rgba(0, 195, 245, 0.16) 0%, transparent 62%),
    linear-gradient(160deg, rgba(8, 10, 15, 0.16) 0%, rgba(8, 10, 15, 0.4) 78%);
  -webkit-backdrop-filter: blur(5px) saturate(1.05);
  backdrop-filter: blur(5px) saturate(1.05);
}

.login-brand__logo {
  align-self: flex-start;
  margin-bottom: 40px;
  text-decoration: none;
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 0.85;
  }

  &:focus-visible {
    outline: 2px solid $lp-accent;
    outline-offset: 6px;
    border-radius: 8px;
  }
}

.login-brand__logo-text {
  font-family: 'Comfortaa', 'Rubik', sans-serif;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #fff;

  span {
    color: $lp-accent;
  }
}

.login-brand__kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  align-self: flex-start;
  margin-bottom: 18px;
  padding: 6px 12px;
  border: 1px solid rgba(0, 195, 245, 0.28);
  border-radius: 999px;
  background: rgba(0, 195, 245, 0.1);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: $lp-accent-2;
}

.login-brand__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: $lp-accent;
  box-shadow: 0 0 0 4px rgba(0, 195, 245, 0.18);
}

.login-brand__title {
  margin: 0 0 16px;
  font-size: clamp(30px, 3.4vw, 42px);
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.03em;
  color: #fff;

  span {
    background: linear-gradient(120deg, $lp-accent, $lp-accent-2);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
}

.login-brand__lead {
  margin: 0 0 28px;
  max-width: 380px;
  font-size: 15.5px;
  line-height: 1.6;
  color: $lp-muted;
}

.login-brand__features {
  display: grid;
  gap: 16px;
  margin: 0 0 32px;
  padding: 0;
  list-style: none;
}

.login-brand__feature {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.login-brand__feature-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(0, 195, 245, 0.22);
  border-radius: 12px;
  background: rgba(0, 195, 245, 0.1);
  color: $lp-accent;
}

.login-brand__feature-body {
  min-width: 0;
}

.login-brand__feature-title {
  margin: 0 0 2px;
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.35;
  color: #fff;
}

.login-brand__feature-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: $lp-muted;
}

.login-brand__footnote {
  margin: auto 0 0;
  padding-top: 28px;
  font-size: 12px;
  color: rgba(154, 160, 184, 0.72);
}

// ── Правая колонка: форма ───────────────────────────────────────────
.login-form-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 48px 44px;
  // Плотное тёмное стекло под форму (читаемость полей и ошибок)
  background-color: $lp-surface;
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.02), transparent 45%);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
}

.login-form-panel__head {
  margin-bottom: 26px;
}

.login-form-panel__eyebrow {
  margin-bottom: 10px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(0, 195, 245, 0.85);
}

.login-form-panel__title {
  margin: 0 0 8px;
  font-size: 26px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.03em;
  color: #fff;
}

.login-form-panel__subtitle {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: $lp-muted;
}

.login-form {
  display: grid;
  gap: 18px;
}

.login-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.login-field__label {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: #c3c9dd;
}

.login-field__control {
  position: relative;
  display: flex;
  align-items: center;

  &:focus-within .login-field__icon {
    color: $lp-accent;
  }
}

.login-field__icon {
  position: absolute;
  left: 14px;
  color: rgba(154, 160, 184, 0.85);
  pointer-events: none;
  transition: color 0.2s ease;
}

.login-field__input {
  width: 100%;
  height: 50px;
  padding: 0 16px 0 44px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  font-size: 15px;
  color: #fff;
  outline: none;
  transition: border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;

  &::placeholder {
    color: rgba(154, 160, 184, 0.6);
  }

  &:hover {
    border-color: rgba(255, 255, 255, 0.18);
  }

  &:focus {
    border-color: rgba(0, 195, 245, 0.65);
    background: rgba(0, 195, 245, 0.06);
    box-shadow: 0 0 0 4px rgba(0, 195, 245, 0.14);
  }

  // Автозаполнение Chrome: сохраняем тёмный фон, белый текст и кольцо фокуса
  &:-webkit-autofill,
  &:-webkit-autofill:hover {
    -webkit-text-fill-color: #fff;
    caret-color: #fff;
    -webkit-box-shadow: 0 0 0 1000px #161c26 inset;
    box-shadow: 0 0 0 1000px #161c26 inset;
    transition: background-color 9999s ease-out 0s;
  }

  &:-webkit-autofill:focus {
    -webkit-text-fill-color: #fff;
    caret-color: #fff;
    -webkit-box-shadow:
      0 0 0 1000px #161c26 inset,
      0 0 0 4px rgba(0, 195, 245, 0.14);
    box-shadow:
      0 0 0 1000px #161c26 inset,
      0 0 0 4px rgba(0, 195, 245, 0.14);
    transition: background-color 9999s ease-out 0s;
  }
}

.login-field__input--password {
  padding-right: 50px;
}

.login-field__toggle {
  position: absolute;
  right: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: rgba(154, 160, 184, 0.85);
  cursor: pointer;
  transition: color 0.2s ease, background-color 0.2s ease;

  &:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.06);
  }

  &:focus-visible {
    outline: 2px solid $lp-accent;
    outline-offset: 2px;
  }
}

.login-form__error {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 0;
  padding: 12px 14px;
  border: 1px solid rgba(242, 95, 92, 0.35);
  border-radius: 12px;
  background: rgba(242, 95, 92, 0.12);
  font-size: 13.5px;
  line-height: 1.45;
  color: #ff9d9a;
}

.login-form__error-icon {
  flex-shrink: 0;
  margin-top: 1px;
  color: $lp-danger;
}

// Кнопка входа — ui-компонент UiButtonsPrimary (variant="blue"):
// градиент, блик, hover-подъём и спиннер loading берутся из него.
// Здесь только геометрия под форму: высота как у инпутов и радиус полей.
// ⚠️ Селектор с .login-form даёт специфичность выше, чем у scoped-правила
// `.universal-button[data-v-…]` из самого компонента (там border-radius
// берётся из var(--border-radius, 6px)) — иначе 6px мог перебивать 12px
// в зависимости от порядка CSS-чанков, и радиусы двух кнопок различались.
.login-form .login-form__submit {
  min-height: 52px;
  margin-top: 4px;
  border-radius: 12px;
  // Подстраховка через токен самого компонента: даже если его правило
  // окажется выше по каскаду, var() даст тот же радиус 12px
  --border-radius: 12px;
}

.login-form__back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  // Высота и кегль — как у основной кнопки UiButtonsPrimary (size-md + min-height 52px),
  // чтобы обе кнопки формы выглядели одной парой
  min-height: 52px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.03);
  font-size: 15px;
  font-weight: 600;
  color: #d7dcec;
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;

  &:hover {
    border-color: rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.07);
    color: #fff;
  }

  &:focus-visible {
    outline: 2px solid $lp-accent;
    outline-offset: 2px;
  }
}

.login-form-panel__hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 22px 0 0;
  font-size: 12.5px;
  line-height: 1.4;
  color: rgba(154, 160, 184, 0.85);
}

.login-form-panel__hint-icon {
  flex-shrink: 0;
  color: rgba(0, 195, 245, 0.8);
}

// ── Адаптив ─────────────────────────────────────────────────────────
@media (max-width: 900px) {
  .login-page {
    align-items: flex-start;
  }

  .login-card {
    grid-template-columns: 1fr;
  }

  .login-brand {
    padding: 30px 28px 26px;
    border-right: none;
    border-bottom: 1px solid $lp-line;
  }

  .login-brand__logo {
    margin-bottom: 22px;
  }

  .login-brand__title {
    font-size: clamp(26px, 6vw, 34px);
  }

  .login-brand__lead {
    margin-bottom: 0;
    max-width: none;
  }

  // На узких экранах список возможностей и подпись скрываем —
  // карточка остаётся компактной, форма выше сгиба
  .login-brand__features,
  .login-brand__footnote {
    display: none;
  }

  .login-form-panel {
    padding: 30px 28px 32px;
  }
}

@media (max-width: 640px) {
  .login-page {
    padding: 16px 12px 28px;
  }

  .login-card {
    border-radius: 20px;
  }

  .login-brand {
    padding: 24px 20px 22px;
  }

  .login-form-panel {
    padding: 26px 20px 28px;
  }

  .login-form-panel__title {
    font-size: 22px;
  }

  .login-form {
    gap: 16px;
  }

  .login-field__input {
    height: 48px;
    font-size: 15px;
  }

  .login-form .login-form__submit,
  .login-form__back {
    min-height: 48px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-card {
    animation: none;
  }

  .login-form .login-form__submit,
  .login-form__back,
  .login-field__input,
  .login-field__toggle {
    transition: none;
  }
}
</style>
