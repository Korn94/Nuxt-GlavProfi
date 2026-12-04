<!-- app/components/pages/public/about/blocks/Cta.vue -->
<template>
  <UiCtaSection
    id="about-contact"
    layout="center"
    title-underline
    badge="Бесплатная консультация и выезд"
    subtitle="Свяжитесь с нами для получения подробной консультации или расчета стоимости вашего проекта!"
    @primary-action="requestContact"
  >
    <template #title>
      Хотите <span class="accent">знать больше?</span>
    </template>

    <template #actions>
      <UiButtonsPrimary variant="blue" size="" @click="requestContact">
        Связаться с нами
      </UiButtonsPrimary>

      <div class="cta-card__messengers">
        <a
          class="cta-card__messenger cta-card__messenger--telegram"
          href="https://t.me/glavprofii"
          target="_blank"
          rel="noopener"
        >
          <Icon name="mdi:telegram" size="20" />
          <span>Написать в Telegram</span>
          <Icon name="mdi:arrow-right" size="18" class="cta-card__messenger-arrow" />
        </a>

        <a
          class="cta-card__messenger cta-card__messenger--max"
          href="https://max.ru/u/f9LHodD0cOLfbBSpAeCwHBcJ83SJtKVj9mVKY7K8OLd6OwYB0gH6g3XE_Cs"
          target="_blank"
          rel="noopener"
        >
          <img
            class="cta-card__messenger-logo"
            src="/icons/max-logo.svg"
            alt=""
            aria-hidden="true"
            width="20"
            height="20"
            loading="lazy"
          />
          <span>Написать в MAX</span>
          <Icon name="mdi:arrow-right" size="18" class="cta-card__messenger-arrow" />
        </a>
      </div>
    </template>

    <template #footer>
      <ul class="cta-card__contacts">
        <li>
          <a href="tel:+79109096947">
            <Icon name="mdi:phone-outline" size="18" />
            <span>+7 (910) 909-69-47</span>
          </a>
        </li>
        <li>
          <a href="mailto:glavprofi@yandex.ru">
            <Icon name="mdi:email-outline" size="18" />
            <span>glavprofi@yandex.ru</span>
          </a>
        </li>
        <li>
          <Icon name="mdi:map-marker-outline" size="18" />
          <span>г. Рязань, Право-Лыбедская ул., 40</span>
        </li>
      </ul>

      <p class="cta-card__note">
        Расчет стоимости — в течение рабочего дня. Не является публичной офертой.
        <NuxtLink to="/requisites">Реквизиты компании</NuxtLink>
      </p>
    </template>
  </UiCtaSection>
</template>

<script setup lang="ts">
import { trackCtaClick } from '~/composables/visitor/trackerCta'

const emit = defineEmits<{
  (e: 'open-contact', label: string): void
}>()

function requestContact() {
  // 📊 CTA → модальная форма заявки
  trackCtaClick('О компании — Связаться с нами', { target: 'О компании' })
  emit('open-contact', 'О компании — Связаться с нами')
}
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;

.cta-card {
  &__messengers {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.75rem;
  }

  &__messenger {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.7rem 1.2rem;
    font-size: 0.95rem;
    font-weight: 500;
    color: rgba($text-light, 0.85);
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 100px;
    transition: all 0.3s ease;

    :deep(svg) {
      color: $blue;
      transition: transform 0.3s ease;
    }

    &-logo {
      display: block;
      width: 20px;
      height: 20px;
      flex-shrink: 0;
      transition: transform 0.3s ease;
    }

    &-arrow {
      opacity: 0.6;
      margin-left: 0.1rem;
    }

    &:hover {
      color: $text-light;
      background: rgba(0, 195, 245, 0.08);
      border-color: rgba(0, 195, 245, 0.5);
      transform: translateY(-2px);

      :deep(svg):first-child,
      .cta-card__messenger-logo {
        transform: scale(1.1);
      }

      .cta-card__messenger-arrow {
        opacity: 1;
        transform: translateX(3px);
      }
    }
  }

  &__contacts {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.7rem 1.6rem;
    margin: 0 0 1.6rem;
    padding: 0;
    list-style: none;

    li {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      font-size: 0.9rem;
      color: rgba($text-light, 0.78);

      :deep(svg) {
        color: $blue;
        flex-shrink: 0;
      }
    }

    a {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      color: inherit;
      transition: color 0.25s ease;

      &:hover {
        color: $blue-light;
      }
    }
  }

  &__note {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.5;
    color: rgba($text-light, 0.42);

    a {
      color: rgba($text-light, 0.62);
      text-decoration: underline;
      text-underline-offset: 3px;

      &:hover {
        color: $blue-light;
      }
    }
  }
}

@media (max-width: 768px) {
  .cta-card {
    &__messengers {
      width: 100%;
    }

    &__messenger {
      justify-content: center;
    }

    &__contacts {
      flex-direction: column;
      align-items: flex-start;
      gap: 0.7rem;
      text-align: left;
    }

    &__note {
      text-align: left;
    }
  }
}
</style>
