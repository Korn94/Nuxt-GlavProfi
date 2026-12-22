<!-- app/components/pages/public/partnerLanding/PartnerRegisterModal.vue -->
<!--
  Модальное окно регистрации партнёра.
  Состояние общее (см. usePartnerRegistration), поэтому окно открывается из двух мест:
  - кнопки «Стать партнёром» (hero и CTA-блок в PartnerClosing);
  - автопопап в конце страницы (usePartnerEndPopup).
-->
<template>
  <Transition name="fade">
    <div
      v-if="isModalOpen"
      class="modal"
      role="dialog"
      aria-modal="true"
      aria-label="Регистрация партнёра"
      @click.self="closeModal"
    >
      <div class="modal__box">
        <button class="modal__close" type="button" aria-label="Закрыть" @click="closeModal">×</button>

        <div class="modal__eyebrow">Регистрация партнёра</div>
        <h2 class="modal__title">Создайте кабинет партнёра.</h2>
        <p class="modal__text">
          Логин, пароль и телефон для связи — этого достаточно, чтобы проверять клиентов и
          следить за сделками. Войти потом можно и по логину, и по телефону.
        </p>

        <PartnerRegisterForm variant="modal" />
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { watch, onBeforeUnmount } from 'vue'
import { usePartnerRegistration } from '~/composables/usePartnerRegistration'
import PartnerRegisterForm from '~/components/pages/public/partnerLanding/PartnerRegisterForm.vue'

const { isModalOpen, close: closeModal } = usePartnerRegistration()

// Окно может появиться само (см. usePartnerEndPopup) — закрытие по Esc обязательно
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') closeModal()
}

watch(isModalOpen, (open) => {
  if (typeof window === 'undefined') return
  if (open) window.addEventListener('keydown', onKeydown)
  else window.removeEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown)
})
</script>

<style lang="scss" scoped>
$ink: #0f1114;

.modal {
  position: fixed;
  inset: 0;
  background: rgba(15, 17, 20, 0.62);
  // Выше шапки сайта (100), нижней мобильной панели (300) и шторки меню (400):
  // иначе затемнение и окно уходят под них.
  z-index: 500;
  padding: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow-y: auto;
  backdrop-filter: blur(4px);

  @media (max-width: 480px) { padding: 12px; }
}

.modal__box {
  background: #fff;
  max-width: 520px;
  width: 100%;
  border-radius: 22px;
  padding: 34px;
  position: relative;

  @media (max-width: 520px) { padding: 24px; }
  @media (max-width: 480px) { padding: 20px; border-radius: 16px; }
}

.modal__close {
  position: absolute;
  right: 18px;
  top: 15px;
  border: 0;
  background: none;
  font-size: 26px;
  cursor: pointer;
  color: #888;
  line-height: 1;
  padding: 4px 10px;
  transition: color 0.2s ease;

  &:hover { color: $ink; }
}

// Надзаголовок окна (в секциях лендинга — .eyebrow, здесь свой, т.к. стили scoped)
.modal__eyebrow {
  font-size: 11.5px;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  font-weight: 800;
  color: #7a7d80;
  margin-bottom: 14px;

  @media (max-width: 480px) { font-size: 10.5px; margin-bottom: 12px; }
}

.modal__title {
  font-size: 32px;
  margin: 0 0 10px;
  letter-spacing: -0.04em;
  color: $ink;
  font-weight: 800;
  line-height: 1.15;

  @media (max-width: 520px) { font-size: 26px; }
  @media (max-width: 480px) { font-size: 22px; }
}

.modal__text {
  color: #666;
  margin: 0;
  font-size: 15px;
  line-height: 1.55;

  @media (max-width: 480px) { font-size: 14px; }
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
