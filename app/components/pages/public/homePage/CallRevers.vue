<!-- app\components\pages\public\homePage\CallRevers.vue -->
<template>
  <div class="container">
    <h2 class="visually-hidden">Заказать обратный звонок</h2>
    <div class="content">
      <div class="textbox">
        <p class="title">
          <span>Заказать</span><br> обратный звонок
        </p>
        <p>
          Оставьте заявку, на консультацию или для выезда на замеры
        </p>
        <p class="dop">Консультация и замер - бесплатно</p>
      </div>
      <form ref="formEl" class="form" @submit.prevent="openConsentModal" @focusin="onFormFocusIn" @input="microForm.onInput">
        <input type="text" class="input" placeholder="Имя" v-model="name" @input="textFilter" required />
        <input type="tel" class="input" placeholder="Телефон" v-phone-format v-model="phoneNumber" required :class="{ 'error-border': phoneError }"/>
        <UiButtonsPrimary type="submit" :disabled="isSubmitting">
          {{ isSubmitting ? 'Отправка...' : 'Отправить' }}
        </UiButtonsPrimary>
      </form>
    </div>

    <!-- Уведомления рендерятся глобально в app.vue (<UiNotificationsContainer />):
         дубль убран — на главной в body телепортировались 3 одинаковых контейнера. -->

    <!-- Модальное окно согласия -->
    <UiFormsConsentModal v-model="showConsentModal" @accept="acceptConsent" />
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useNotifications } from '~/composables/useNotifications'
import { onFormInteraction } from '~/composables/visitor/trackerForms'
import { bindFormMicro, observeFormView } from '~/composables/visitor/trackerFormMicro'
import { isCompleteRuPhone } from 'shared/utils/phone'

// Данные формы
const name = ref('')
const phoneNumber = ref('')
const phoneError = ref(false)
const showConsentModal = ref(false)
const isSubmitting = ref(false)

/** Подпись формы: одна и та же для form_open и form_submit */
const FORM_SOURCE = 'Главная — обратный звонок'
const onFormFocus = onFormInteraction(FORM_SOURCE)

// 📊 Микро-трекинг: показ формы в viewport, первый фокус на поле, первый ввод
const formEl = ref(null)
const microForm = bindFormMicro(FORM_SOURCE)
let stopFormView = null

const onFormFocusIn = (event) => {
  onFormFocus()
  microForm.onFocusIn(event)
}

onMounted(() => {
  stopFormView = observeFormView(formEl.value, FORM_SOURCE)
})

onBeforeUnmount(() => {
  stopFormView?.()
  stopFormView = null
})

// Композабл для уведомлений
const notifications = useNotifications()

function textFilter() {
  name.value = name.value
    .replace(/\d/g, '')
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 40)
}

// Открытие модального окна после валидации
function openConsentModal() {
  phoneError.value = !isCompleteRuPhone(phoneNumber.value)
  
  if (phoneError.value) {
    notifications.error('Введите корректный номер телефона', 'Ошибка')
    return
  }
  showConsentModal.value = true
}

// Отправка формы через безопасный API-эндпоинт
async function acceptConsent() {
  showConsentModal.value = false
  isSubmitting.value = true

  // ✅ Формируем структурированные данные для бэкенда
  const formData = {
    name: name.value.trim(),
    phone: phoneNumber.value,
    comment: '', // В этой форме нет комментария
    source: FORM_SOURCE,
    // Дублируем message для обратной совместимости и логов
    message: `📞 Заявка с Главной (центр):\n👤 ФИО: ${name.value || 'Аноним'}\n📱 Телефон: ${phoneNumber.value}`
  }

  try {
    const response = await fetch('/api/send-message', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(formData) // 👈 Отправляем объект, а не только message
    })

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.statusMessage || result.description || 'Ошибка отправки')
    }

    // ✅ Успех: показываем уведомление и очищаем форму
    notifications.success('Заявка отправлена! Мы свяжемся с вами.', 'Успех')
    
    // Очистка полей
    name.value = ''
    phoneNumber.value = ''
    
    // Логируем статус каналов (если бэкенд вернул)
    if (result.channels) {
      console.log('📊 Статус отправки:', result.channels)
    }
    
  } catch (error) {
    console.error('Ошибка при отправке формы:', error)
    notifications.error('Не удалось отправить заявку. Попробуйте позже.', 'Ошибка')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;
@use '@/assets/styles/mixins' as *;

.error-border {
  border-color: $red !important;
}

.container {
  @include section-padding;
  background: $background-dark;
  color: $text-light;
  position: relative;

  .content {
    @include section-container;
    display: flex;
    align-items: center;
    gap: 2rem;

    .textbox {
      flex: 3;

      .title {
        font-family: 'Rubik', sans-serif;
        font-size: 2.5rem;
        font-weight: 700;
        line-height: 1.2;
        margin: 0 0 1rem;
        color: $text-light;

        span {
          color: $blue;
        }
      }

      p {
        margin: 0 0 1rem;
        line-height: 1.6;
        color: rgba($text-light, 0.8);

        &:last-child {
          margin: 0;
        }
      }

      .dop {
        color: $blue;
        font-weight: 500;
      }
    }

    .form {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 1em;

      .input {
        width: 100%;
        padding: 10px 15px;
        border: 1px solid $border-color;
        border-radius: $border-radius;
        outline: none;
        color: $text-light;
        background: $background-dark;
        transition: all 0.3s ease;
        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.05);

        &::placeholder {
          color: rgba($text-light, 0.5);
        }

        &:focus {
          border-color: $blue;
          box-shadow: 0 0 0 3px rgba(0, 195, 245, 0.15);
        }
      }
    }
  }
}

@media (max-width: 768px) {
  .container .content {
    flex-direction: column;
    align-items: center;

    .form {
      width: 100%;
      max-width: 400px;
      margin-top: 2em;
    }
  }
}
</style>