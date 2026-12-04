<!-- app/components/ui/cta/Section.vue -->
<!--
  Универсальный презентационный CTA-блок.

  Отвечает только за визуал: тёмная карточка со свечениями, заголовок,
  подзаголовок, кнопка/экшены и опциональный футер.

  Поведение (модалка, партнёрская форма, аналитика) остаётся на странице:
  компонент эмитит `primary-action`, а страница решает, что делать дальше.
-->
<template>
  <section
    :id="id"
    class="ui-cta"
    :class="[
      `ui-cta--bg-${background}`,
      `ui-cta--${layout}`,
      {
        'ui-cta--compact-top': compactTop,
        'ui-cta--underline': titleUnderline,
      },
    ]"
    :style="rootStyle"
  >
    <div class="container">
      <div class="ui-cta__card">
        <span class="ui-cta__glow ui-cta__glow--one" aria-hidden="true" />
        <span class="ui-cta__glow ui-cta__glow--two" aria-hidden="true" />

        <div class="ui-cta__inner">
          <div class="ui-cta__content">
            <slot name="badge">
              <span v-if="badge" class="ui-cta__badge">
                <span class="ui-cta__badge-dot" aria-hidden="true" />
                {{ badge }}
              </span>
            </slot>

            <slot name="eyebrow">
              <div v-if="eyebrow" class="ui-cta__eyebrow">{{ eyebrow }}</div>
            </slot>

            <h2 v-if="title || $slots.title" class="ui-cta__title">
              <slot name="title">{{ title }}</slot>
            </h2>

            <slot name="subtitle">
              <p v-if="subtitle" class="ui-cta__subtitle">{{ subtitle }}</p>
            </slot>

            <slot />
          </div>

          <div v-if="$slots.actions || buttonText" class="ui-cta__actions">
            <slot name="actions">
              <UiButtonsPrimary
                :variant="buttonVariant"
                :icon="buttonIcon"
                @click="emit('primary-action')"
              >
                {{ buttonText }}
              </UiButtonsPrimary>
            </slot>
          </div>
        </div>

        <div v-if="$slots.footer" class="ui-cta__footer">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    /** Якорь секции (например, join или about-contact) */
    id?: string
    /** Фон секции вокруг карточки */
    background?: 'light' | 'dark' | 'none'
    /** center — контент по центру, split — текст слева, кнопка справа */
    layout?: 'center' | 'split'
    /** Уменьшить верхний отступ, если сверху уже есть отступ у предыдущей секции */
    compactTop?: boolean
    /** Бейдж с пульсирующей точкой */
    badge?: string
    /** Надзаголовок (как «Следующий шаг» в партнёрском блоке) */
    eyebrow?: string
    /** Текст заголовка. Для акцента используйте слот #title */
    title?: string
    /** Текст подзаголовка. Для разметки используйте слот #subtitle */
    subtitle?: string
    /** Текст основной кнопки */
    buttonText?: string
    /** Вариант основной кнопки из UiButtonsPrimary */
    buttonVariant?: 'light' | 'dark' | 'outline' | 'outline-dark' | 'blue'
    /** Иконка основной кнопки. Не задана — дефолтная стрелка для variant="blue"; "" — отключить */
    buttonIcon?: string
    /** Акцентный цвет карточки (CSS-переменная --cta-accent) */
    accent?: string
    /** Показать градиентную полоску под заголовком */
    titleUnderline?: boolean
  }>(),
  {
    background: 'light',
    layout: 'center',
    compactTop: false,
    buttonVariant: 'blue',
    titleUnderline: false,
  },
)

const emit = defineEmits<{
  (e: 'primary-action'): void
}>()

const rootStyle = computed(() =>
  props.accent ? { '--cta-accent': props.accent } : undefined,
)
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.ui-cta {
  @include section-padding;
  position: relative;
  scroll-margin-top: 90px;

  &--bg-light {
    background: $background-light;
    color: $text-dark;
  }

  &--bg-dark {
    background: $background-dark;
    color: $text-light;
  }

  &--bg-none {
    background: transparent;
  }

  .container {
    @include section-container;
  }

  &--compact-top {
    padding-top: 5rem;

    @media (max-width: 768px) {
      padding-top: 1rem;
    }
  }
}

.ui-cta__card {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: clamp(1.75rem, 4.5vw, 3.25rem);
  color: $text-light;
  background: linear-gradient(145deg, #202329 0%, #121417 65%, #0b0d10 100%);
  border: 1px solid rgba(0, 195, 245, 0.22);
  border-radius: 24px;
  box-shadow:
    0 24px 60px rgba(0, 0, 0, 0.28),
    0 0 0 1px rgba(255, 255, 255, 0.03) inset;

  @media (max-width: 768px) {
    border-radius: 20px;
  }
}

.ui-cta__glow {
  position: absolute;
  z-index: 0;
  border-radius: 50%;
  filter: blur(90px);
  pointer-events: none;

  &--one {
    top: -180px;
    left: -120px;
    width: 420px;
    height: 420px;
    // Два объявления: color-mix — прогрессивное улучшение для accent,
    // первый вариант остаётся фолбэком для старых браузеров.
    background: radial-gradient(circle, rgba(0, 195, 245, 0.28), transparent 70%);
    background: radial-gradient(
      circle,
      color-mix(in srgb, var(--cta-accent, #{$blue}) 28%, transparent),
      transparent 70%
    );
  }

  &--two {
    right: -120px;
    bottom: -180px;
    width: 380px;
    height: 380px;
    background: radial-gradient(circle, rgba(2, 254, 255, 0.14), transparent 70%);
  }

  @media (max-width: 768px) {
    &--one {
      width: 300px;
      height: 300px;
    }

    &--two {
      width: 260px;
      height: 260px;
    }
  }
}

.ui-cta__inner {
  position: relative;
  z-index: 1;
}

.ui-cta--center {
  text-align: center;

  .ui-cta__inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.5rem;
  }

  .ui-cta__content {
    width: 100%;
    max-width: 780px;
  }

  .ui-cta__subtitle {
    margin-inline: auto;
  }

  .ui-cta__actions {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    width: 100%;
  }
}

.ui-cta--split {
  .ui-cta__inner {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2rem;
    align-items: center;
  }

  .ui-cta__content {
    max-width: 720px;
  }

  .ui-cta__actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }

  .ui-cta__footer {
    text-align: left;
  }

  @media (max-width: 900px) {
    .ui-cta__inner {
      grid-template-columns: 1fr;
      gap: 1.5rem;
    }

    .ui-cta__actions {
      justify-content: flex-start;
    }
  }
}

.ui-cta__badge {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.9rem;
  margin-bottom: 1.25rem;
  font-size: 0.8rem;
  font-weight: 500;
  color: rgba($text-light, 0.88);
  background: rgba(0, 195, 245, 0.08);
  border: 1px solid rgba(0, 195, 245, 0.28);
  border-radius: 100px;
}

.ui-cta__badge-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--cta-accent, #{$green});
  box-shadow: 0 0 0 4px rgba(0, 195, 245, 0.12);
  animation: uiCtaPulse 2s ease-in-out infinite;
}

.ui-cta__eyebrow {
  margin-bottom: 0.9rem;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--cta-accent, #{$blue});
}

.ui-cta__title {
  position: relative;
  margin: 0 0 1rem;
  font-family: 'Rubik', sans-serif;
  font-size: clamp(1.75rem, 3.6vw, 2.75rem);
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.03em;
  color: $text-light;

  :deep(span),
  :deep(.accent) {
    background: linear-gradient(
      120deg,
      var(--cta-accent, #{$blue}),
      var(--cta-accent-2, #{$blue-light})
    );
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }

  @media (max-width: 768px) {
    font-size: clamp(1.5rem, 5.5vw, 2rem);
  }
}

/*
  В центрированных блоках (About, прайс) заголовок чуть компактнее:
  split-вариант партнёрского лендинга остаётся крупным, как в исходнике.
*/
.ui-cta--center .ui-cta__title {
  font-size: clamp(1.6rem, 3.2vw, 2.4rem);
  line-height: 1.15;
}

.ui-cta--underline .ui-cta__title {
  padding-bottom: 1rem;

  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    width: 80px;
    height: 4px;
    background: $blue-gradient;
    border-radius: 2px;
    transform: translateX(-50%);
  }
}

.ui-cta--split.ui-cta--underline .ui-cta__title {
  &::after {
    left: 0;
    transform: none;
  }
}

.ui-cta__subtitle {
  max-width: 620px;
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.6;
  color: rgba($text-light, 0.75);

  @media (max-width: 480px) {
    font-size: 0.95rem;
  }
}

.ui-cta__footer {
  position: relative;
  z-index: 1;
  margin-top: 2rem;
  padding-top: 1.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 0.9rem;
  color: rgba($text-light, 0.7);
}

@keyframes uiCtaPulse {
  0%,
  100% {
    box-shadow: 0 0 0 4px rgba(0, 195, 245, 0.12);
  }

  50% {
    box-shadow: 0 0 0 8px rgba(0, 195, 245, 0.04);
  }
}
</style>
