<!-- app/components/pages/public/remontPomescheniy/index/blocks/CTASection.vue -->
<!--
  Финальный CTA страницы «Ремонт коммерческих помещений».

  Визуал карточки (тёмный фон, свечения, бейдж с пульсирующей точкой,
  заголовок, экшены и футер) отдан общему UiCtaSection. Здесь остаётся
  только то, что специфично для страницы: trust-бейджи, ссылка на
  телеграм и модальная форма заявки с её аналитикой.
-->
<template>
  <UiCtaSection
    layout="center"
    badge="Свободно 3 слота на этот месяц"
    subtitle="Оставьте заявку — подготовим коммерческое предложение с детальной сметой в течение 24 часов. Или напишите нам напрямую в телеграме."
  >
    <template #title>
      Готовы обсудить <span class="accent">ваш проект</span>?
    </template>

    <!-- Trust-бейджи -->
    <ul class="cta-features">
      <li><Icon name="mdi:clock-fast" size="16" /> Смета за 24 часа</li>
      <li><Icon name="mdi:shield-check-outline" size="16" /> Договор и гарантия</li>
      <li><Icon name="mdi:account-hard-hat-outline" size="16" /> Свои мастера</li>
    </ul>

    <!-- Кнопки действий -->
    <template #actions>
      <UiButtonsPrimary
        variant="blue"
        size="lg"
        class="cta-actions__button"
        @click="openModal"
      >
        Получить коммерческое предложение
      </UiButtonsPrimary>

      <a :href="telegramLink" class="cta-actions__link" target="_blank" rel="noopener">
        <Icon name="mdi:telegram" size="20" />
        <span>Обсудить в телеграме</span>
        <Icon name="mdi:arrow-right" size="18" class="cta-actions__link-arrow" />
      </a>
    </template>

    <!-- Дисклеймер -->
    <template #footer>
      <p class="cta-note">
        Расчет стоимости в течение 24 часов. Не является публичной офертой.
      </p>
    </template>
  </UiCtaSection>

  <!-- Модальная форма -->
  <UiFormsContactForm
    v-if="showModal"
    source="Ремонт помещений — CTA-блок"
    @close="closeModal"
    @formSubmitted="handleFormSubmitted"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { trackCtaClick } from '~/composables/visitor/trackerCta'

const telegramLink = 'https://t.me/glavprofii'
const showModal = ref(false)

function openModal() {
  // 📊 CTA → модальная форма заявки
  trackCtaClick('Ремонт помещений — Получить КП', { target: 'Ремонт помещений — CTA-блок' })
  showModal.value = true
}

function closeModal() {
  showModal.value = false
}

function handleFormSubmitted() {
  closeModal()
}
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;

// Trust-бейджи под подзаголовком (слот по умолчанию UiCtaSection)
.cta-features {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem 1.4rem;
  margin: 1.5rem 0 0;
  padding: 0;
  list-style: none;

  li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.88rem;
    font-weight: 500;
    color: rgba($text-light, 0.78);

    :deep(svg) {
      color: $blue;
    }
  }

  @media (max-width: 480px) {
    gap: 0.5rem 1rem;

    li {
      font-size: 0.82rem;
    }
  }
}

// Экшены: основная кнопка + ссылка на телеграм
.cta-actions {
  &__button {
    // Скругление как в исходном дизайне блока (у кнопки по умолчанию 6px)
    border-radius: 12px;
  }

  &__link {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.7rem 1.2rem;
    font-size: 0.98rem;
    font-weight: 500;
    color: rgba($text-light, 0.85);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 100px;
    background: rgba(255, 255, 255, 0.03);
    transition: all 0.3s ease;

    :deep(svg) {
      color: $blue;
      transition: transform 0.3s ease;
    }

    &-arrow {
      opacity: 0.6;
      margin-left: 0.15rem;
    }

    &:hover {
      color: $text-light;
      border-color: rgba(0, 195, 245, 0.5);
      background: rgba(0, 195, 245, 0.08);
      transform: translateY(-2px);

      :deep(svg):first-child {
        transform: scale(1.1);
      }

      .cta-actions__link-arrow {
        transform: translateX(3px);
        opacity: 1;
      }
    }
  }
}

// Дисклеймер в футере карточки
.cta-note {
  max-width: 480px;
  margin: 0 auto;
  font-size: 0.8rem;
  line-height: 1.45;
  color: rgba($text-light, 0.42);
}
</style>
