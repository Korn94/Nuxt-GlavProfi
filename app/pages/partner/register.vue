<!-- app/pages/partner/register.vue -->
<!--
  Публичная страница самостоятельной регистрации партнёра (риелторы/брокеры).
  Позже появятся аналогичные страницы для дизайнеров и других категорий —
  форма общая (PartnerRegisterForm), отличается только текст и partnerType.
-->
<template>
  <div class="preg">
    <div class="preg__nav-wrap">
      <nav class="preg__nav">
        <NuxtLink class="logo" to="/partner">
          Глав <span class="pill">Профи</span>
        </NuxtLink>
        <div class="preg__nav-links">
          <NuxtLink class="navlink" to="/partner">О программе</NuxtLink>
          <NuxtLink class="navlink navlink--primary" to="/login?redirect=/cabinet/partner">Вход</NuxtLink>
        </div>
      </nav>
    </div>

    <main class="preg__main">
      <div class="preg__container">
        <div class="preg__card">
          <div class="preg__intro">
            <div class="kicker"><span class="dot"></span>Партнёрская программа</div>
            <h1 class="preg__title">Создайте кабинет партнёра.</h1>
            <p class="preg__lead">
              Логин, пароль и телефон для связи — всё, что нужно, чтобы начать передавать
              клиентов на ремонт коммерческих помещений и получать вознаграждение.
            </p>
            <ul class="preg__list">
              <li>Проверяйте клиента перед передачей — не закреплён ли он за другим партнёром</li>
              <li>Следите за этапами сделки: от заявки до выплаты вознаграждения</li>
              <li>Входите в кабинет по логину или по номеру телефона</li>
            </ul>
          </div>

          <div class="preg__form-card">
            <div class="preg__form-head">
              <div class="preg__form-eyebrow">Регистрация</div>
              <h2 class="preg__form-title">Пара минут — и кабинет готов</h2>
            </div>
            <PartnerRegisterForm variant="page" />
          </div>
        </div>

        <footer class="preg__footer">
          <div>ГлавПрофи · Ремонт и отделка коммерческих помещений · Рязань</div>
          <div>Партнёрская программа</div>
        </footer>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import PartnerRegisterForm from '~/components/pages/public/partnerLanding/PartnerRegisterForm.vue'

definePageMeta({
  layout: 'header',
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'ГлавПрофи — регистрация партнёра',
})
</script>

<style lang="scss" scoped>
$bg: #f4f5f3;
$ink: #0f1114;
$accent: #4dd6ff;
$accent-2: #22bdf0;
$line: #e4e6e0;
$dark: #171a1c;

.preg {
  min-height: 100vh;
  background: $bg;
  color: $ink;
  font-family: 'Rubik', sans-serif;
  line-height: 1.45;

  // На мобильных/планшетах снизу фиксированная панель навигации сайта
  // (z-index: 300) — оставляем под неё место, чтобы футер не прятался за панелью.
  @media (max-width: 840px) {
    padding-bottom: calc(84px + env(safe-area-inset-bottom, 0px));
  }
}

// Своя шапка страницы: фиксирована поверх шапки сайта (у неё z-index: 100),
// поэтому верхнюю навигацию здесь играет именно этот блок.
.preg__nav-wrap {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 150;
  background: rgba(244, 245, 243, 0.97);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.preg__nav {
  max-width: 1180px;
  margin: 0 auto;
  padding: 0 28px;
  height: 82px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  @media (max-width: 768px) { padding: 0 20px; height: 72px; }
  @media (max-width: 480px) { padding: 0 16px; height: 64px; }
}

.logo {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 900;
  letter-spacing: -0.04em;
  font-size: 24px;
  color: $ink;
  text-decoration: none;

  .pill {
    background: $accent;
    color: #0a1a22;
    padding: 2px 10px;
    border-radius: 9px;
    display: inline-block;
    margin-left: 4px;
  }

  @media (max-width: 480px) { font-size: 20px; }
}

.preg__nav-links {
  display: flex;
  align-items: center;
  gap: 18px;

  @media (max-width: 480px) { gap: 10px; }
}

.navlink {
  font-size: 14px;
  color: #555;
  font-weight: 500;
  text-decoration: none;
  transition: color 0.2s;

  &:hover { color: $ink; }

  @media (max-width: 560px) {
    font-size: 13px;
  }
}

.navlink--primary {
  background: $dark;
  color: #fff;
  padding: 9px 16px;
  border-radius: 10px;
  font-weight: 700;

  &:hover { color: #fff; opacity: 0.9; }

  @media (max-width: 560px) { padding: 7px 12px; }
}

.preg__main {
  // Верхний отступ = высота фиксированной навигации (82 / 72 / 64) + воздух
  padding: 138px 0 40px;

  @media (max-width: 768px) { padding: 108px 0 32px; }
  @media (max-width: 480px) { padding: 88px 0 24px; }
}

.preg__container {
  max-width: 1180px;
  margin: 0 auto;
  padding: 0 28px;

  @media (max-width: 768px) { padding: 0 20px; }
  @media (max-width: 480px) { padding: 0 16px; }
}

.preg__card {
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 48px;
  align-items: center;
  background: #fff;
  border: 1px solid $line;
  border-radius: 24px;
  padding: 48px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.06);

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
    gap: 32px;
    padding: 32px;
  }
  @media (max-width: 480px) { padding: 22px; border-radius: 18px; gap: 24px; }
}

.kicker {
  display: inline-flex;
  gap: 10px;
  align-items: center;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: #555;
  margin-bottom: 20px;
}

.dot {
  width: 8px;
  height: 8px;
  background: $accent;
  border-radius: 50%;
  box-shadow: 0 0 0 4px rgba(77, 214, 255, 0.25);
  flex-shrink: 0;
}

.preg__title {
  font-size: clamp(32px, 3.6vw, 46px);
  line-height: 1.02;
  letter-spacing: -0.05em;
  margin: 0 0 18px;
  font-weight: 900;
  color: $ink;

  @media (max-width: 480px) { font-size: clamp(26px, 8vw, 32px); margin-bottom: 14px; }
}

.preg__lead {
  font-size: 17px;
  color: #4a4d50;
  margin: 0 0 22px;
  line-height: 1.55;

  @media (max-width: 480px) { font-size: 15px; margin-bottom: 18px; }
}

.preg__list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 12px;

  li {
    position: relative;
    padding-left: 26px;
    font-size: 14.5px;
    color: #555;
    line-height: 1.5;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 4px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: rgba(77, 214, 255, 0.22);
      border: 3px solid $accent-2;
      box-sizing: border-box;
    }
  }
}

.preg__form-card {
  background: $bg;
  border: 1px solid $line;
  border-radius: 18px;
  padding: 28px;

  @media (max-width: 480px) { padding: 20px; border-radius: 14px; }
}

.preg__form-head {
  margin-bottom: 18px;
}

.preg__form-eyebrow {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #7a7d80;
  margin-bottom: 8px;
}

.preg__form-title {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: $ink;
  line-height: 1.2;

  @media (max-width: 480px) { font-size: 19px; }
}

.preg__footer {
  padding: 38px 0 10px;
  color: #7a7d80;
  font-size: 13px;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;

  @media (max-width: 640px) { flex-direction: column; gap: 8px; padding: 24px 0 6px; }
  @media (max-width: 480px) { font-size: 12px; }
}
</style>
