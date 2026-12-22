<!-- app/components/pages/Cabinet/partner/ui/PartnerOnboarding.vue -->
<!--
  Онбординг нового партнёра: показывается на главной кабинета (/cabinet/partner),
  пока нет ни одной сделки. Вместо пассивной заглушки «Пока нет ни одной сделки»
  ведёт к главному действию — передаче первого клиента.
-->
<template>
  <section class="po">
    <div class="po__badge">
      <Icon name="mdi:handshake-outline" size="14" />
      Партнёрская программа
    </div>

    <h2 class="po__title">Кабинет готов. Осталось передать первого клиента.</h2>
    <p class="po__text">
      Передайте контакт клиента, которому нужен ремонт или отделка коммерческого помещения, —
      дальше переговоры, замер и работы берём на себя.
    </p>

    <ol class="po__steps">
      <li class="po__step">
        <span class="po__step-num">1</span>
        <div class="po__step-body">
          <b>Проверяем номер</b>
          <span>Показываем, не передан ли клиент другому партнёру ранее.</span>
        </div>
      </li>
      <li class="po__step">
        <span class="po__step-num">2</span>
        <div class="po__step-body">
          <b>Заполняете короткую карточку</b>
          <span>Имя, телефон, объект и задача — пара минут.</span>
        </div>
      </li>
      <li class="po__step">
        <span class="po__step-num">3</span>
        <div class="po__step-body">
          <b>Мы ведём сделку</b>
          <span>Статус виден в кабинете, вознаграждение — после первого платежа клиента.</span>
        </div>
      </li>
    </ol>

    <div class="po__actions">
      <NuxtLink to="/cabinet/partner/new-lead" class="po__btn po__btn--dark">
        <Icon name="mdi:account-plus-outline" size="16" />
        Передать клиента
      </NuxtLink>
      <NuxtLink to="/cabinet/partner/check-phone" class="po__btn po__btn--light">
        Проверить номер
      </NuxtLink>
    </div>

    <p class="po__note">
      Клиент закрепляется за вами на 90 дней. Вознаграждение фиксированное — от 30 000 ₽,
      выплачивается одной суммой после первого платежа.
      <NuxtLink to="/partner#how" class="po__note-link">Как это работает</NuxtLink>
    </p>
  </section>
</template>

<style lang="scss" scoped>
// Цвета — только из токенов темы кабинета партнёра
// (app/assets/styles/partner-theme.scss): светлая = как было, тёмная = как в админке.
.po {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: 18px;
  padding: 32px 28px;
  box-shadow: var(--pc-shadow);

  &__badge {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 6px 12px;
    border-radius: 100px;
    background: var(--pc-accent-dim);
    color: var(--pc-accent-ink);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  &__title {
    margin: 4px 0 0;
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.15;
    color: var(--pc-ink);
    max-width: 620px;
  }

  &__text {
    margin: 0;
    font-size: 14px;
    color: var(--pc-text-secondary);
    line-height: 1.6;
    max-width: 600px;
  }

  &__steps {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    width: 100%;
  }

  &__step {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 16px;
    border: 1px solid var(--pc-border-soft);
    border-radius: 14px;
    background: var(--pc-surface-2);
  }

  &__step-num {
    flex-shrink: 0;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--pc-accent-dim);
    color: var(--pc-accent-ink);
    font-size: 13px;
    font-weight: 800;
  }

  &__step-body {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;

    b {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--pc-ink);
      line-height: 1.3;
    }

    span {
      font-size: 12.5px;
      color: var(--pc-muted);
      line-height: 1.45;
    }
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 10px;
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 13px 22px;
    border-radius: 11px;
    font-size: 14.5px;
    font-weight: 700;
    text-decoration: none;
    white-space: nowrap;
    transition: transform 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;

    &--dark {
      background: var(--pc-btn-primary-bg);
      color: var(--pc-btn-primary-text);

      &:hover {
        transform: translateY(-1px);
        color: var(--pc-btn-primary-text);
        opacity: 0.92;
      }
    }

    &--light {
      background: var(--pc-btn-secondary-bg);
      border: 1px solid var(--pc-btn-secondary-border);
      color: var(--pc-btn-secondary-text);

      &:hover { border-color: var(--pc-accent); }
    }
  }

  &__note {
    margin: 4px 0 0;
    font-size: 12.5px;
    color: var(--pc-muted);
    line-height: 1.55;
  }

  &__note-link {
    color: var(--pc-accent-ink);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;

    &:hover { color: var(--pc-ink); }
  }
}

@media (max-width: 900px) {
  .po__steps { grid-template-columns: 1fr; }
}

@media (max-width: 640px) {
  .po { padding: 22px 18px; }
  .po__title { font-size: 21px; }
  .po__btn { width: 100%; }
  .po__actions { flex-direction: column; align-items: stretch; width: 100%; }
}
</style>
