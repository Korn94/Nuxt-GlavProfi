<!-- app\components\Layout\Footer\index.vue -->
<template>
  <footer class="footer">
    <div class="footer-container">
      <!-- Левая часть: информация о компании -->
      <div class="footer-info">
        <!--
          ⚠️ Подписи колонок подвала — `div`, а не `h2`/`h3`: это не разделы
          документа. Раньше «Рязань · Москва» попадал в уровень H2 рядом с 10
          категориями прайса и ломал оглавление страницы. Текст, порядок и вид
          не меняются: всё оформление задаёт класс `.footer-title`, а
          `font-family`/`line-height`, которые приходили от глобальных правил
          `h2/h3` (app/assets/styles/index.scss), перенесены в этот класс.
        -->
        <div class="footer-title">Рязань <span class="white">·</span> Москва</div>
        <p class="footer-text">
          Отделка и ремонт помещений любой сложности<br>
          От косметического ремонта до полной реконструкции
        </p>
        <div class="footer-title">Головной офис в Рязани</div>
        <ul class="footer-details">
          <li>
            <button class="footer-detail-btn" @click="copyWithNotification('622907683792', 'ИНН скопирован')" title="Нажмите, чтобы скопировать ИНН">
              <strong>ИНН: </strong>
              <span>622907683792</span>
            </button>
          </li>
          <li>
            <button class="footer-detail-btn" @click="openEmail()" title="Нажмите, чтобы открыть почтовый клиент">
              <strong>Электронная почта: </strong>
              <span>glavprofi@yandex.ru</span>
            </button>
          </li>
          <li>
            <button class="footer-detail-btn" @click="handlePhoneClick('+7 (910) 909-69-47')" title="Нажмите, чтобы скопировать номер телефона">
              <strong>Телефон: </strong>
              <span>+7 (910) 909-69-47</span>
            </button>
          </li>
          <li>
            <strong>Наш офис: </strong>
            <span>г. Рязань, Право-Лыбедская ул., 40</span>
          </li>
          <!-- <li>
            <NuxtLink to="/requisites">Реквизиты компании</NuxtLink>
          </li> -->
        </ul>
      </div>

      <!-- Центральная часть: навигация -->
      <div class="footer-links">
        <div class="footer-title">Полезные ссылки</div>
        <ul class="footer-nav">
          <li>
            <NuxtLink to="/about">О компании</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/projects">Портфолио</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/remont-pomescheniy">Услуги</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/prices/otdelochnye-raboty">Прайс-лист</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/contacts">Контакты</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/privacy-policy">Политика конфиденциальности</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/terms-of-service">Условия использования</NuxtLink>
          </li>
          <li>
            <!--
              ⚠️ `:prefetch="false"`: клиентский prefetch маршрута /login тянул
              в простое чанки кабинета (login.css, cabinet.css и т.д.) на каждой
              публичной странице. Ссылка нужна, предзагрузка кабинета — нет.
            -->
            <NuxtLink to="/login" :prefetch="false">Войти</NuxtLink>
          </li>
          <!-- <li>
            <NuxtLink to="/telegram">Вход через ТГ</NuxtLink>
          </li> -->
        </ul>
      </div>

      <!-- Правая часть: социальные сети и форма связи -->
      <div class="footer-social">
        <div class="footer-title">Обратный звонок</div>
        <!-- Форма связи -->
        <form ref="formEl" class="footer-contact-form" @submit.prevent="openConsentModal" @focusin="onFooterFormFocusIn" @input="microForm.onInput">
          <input type="tel" name="phone" v-model="phoneNumber" v-phone-format placeholder="Обратный звонок" required
            :class="{ 'error-border': phoneError }" :disabled="isSubmitting" />
          <!-- Изменили type="button" на type="submit" и убрали @click -->
          <UiButtonsPrimary type="submit" :disabled="isSubmitting">
            {{ isSubmitting ? '...' : 'Отправить' }}
          </UiButtonsPrimary>
        </form>

        <div class="social-icons">
          <a href="https://max.ru/u/f9LHodD0cOLfbBSpAeCwHBcJ83SJtKVj9mVKY7K8OLd6OwYB0gH6g3XE_Cs" target="_blank"
            rel="noopener noreferrer" aria-label="Наш Max">
            <!-- ⚡ Локальный файл (public/icons) вместо hotlink на maxicons.ru:
                 внешний домен без preconnect — лишний DNS/TLS и риск, что
                 чужой сайт отдаст 404/заблокирует хотлинк. -->
            <img src="/icons/max-logo.svg" alt="MAX" width="22" height="22" class="ico" />
          </a>
          <a href="tg://resolve?domain=glavprofii" target="_blank" rel="noopener noreferrer" aria-label="Наш Telegram">
            <Icon name="mdi:telegram" class="ico" size="28px" />
          </a>
          <!-- <a href="https://vk.com/glavprofi" target="_blank" rel="noopener noreferrer">
            <Icon name="mdi:vk" class="ico" size="28px" />
          </a>
          <a href="https://instagram.com/glavprofi" target="_blank" rel="noopener noreferrer">
            <Icon name="mdi:instagram" class="ico" size="28px" />
          </a>
          <a href="https://youtube.com/@glavstroy62" target="_blank" rel="noopener noreferrer">
            <Icon name="mdi:youtube" class="ico" size="28px" />
          </a> -->
        </div>

      </div>
    </div>
    <LayoutFooterLabel />

    <!-- Нижняя часть: копирайт -->
    <div class="footer-bottom">
      <p class="footer-copyright">
        &copy; 2014–{{ currentYear }} <span>Глав Профи.</span> Все права защищены.
      </p>
    </div>

    <UiFormsConsentModal v-model="showConsentModal" @accept="acceptConsent" />

    <!-- Уведомления рендерятся глобально в app.vue (<UiNotificationsContainer />):
         здесь дубль убран, иначе на каждой публичной странице в body
         телепортировались 2–3 одинаковых контейнера с одним и тем же списком. -->
  </footer>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useNotifications } from '~/composables/useNotifications'
import { useCopyFeedback } from '~/composables/useCopyFeedback'
import { trackVisitorEvent } from '~/composables/useVisitorTracker'
import { onFormInteraction } from '~/composables/visitor/trackerForms'
import { bindFormMicro, observeFormView } from '~/composables/visitor/trackerFormMicro'
import { trackFormFieldError } from '~/composables/visitor/trackerFormFields'
import { isCompleteRuPhone } from 'shared/utils/phone'

// Данные
const currentYear = new Date().getFullYear()
const phoneNumber = ref('')
const showConsentModal = ref(false)
const phoneError = ref(false)
const isSubmitting = ref(false)

/** Подпись формы: одна и та же для form_open и form_submit */
const FOOTER_FORM_SOURCE = 'Футер — обратный звонок'
const onFooterFormFocus = onFormInteraction(FOOTER_FORM_SOURCE)

// 📊 Микро-трекинг: показ формы в viewport, первый фокус на поле, первый ввод
const formEl = ref(null)
const microForm = bindFormMicro(FOOTER_FORM_SOURCE)
let stopFormView = null

const onFooterFormFocusIn = (event) => {
  onFooterFormFocus()
  microForm.onFocusIn(event)
}

onMounted(() => {
  stopFormView = observeFormView(formEl.value, FOOTER_FORM_SOURCE)
})

onBeforeUnmount(() => {
  stopFormView?.()
  stopFormView = null
})

// Композабл для уведомлений (формы обратного звонка)
const notifications = useNotifications()

// Копирование в буфер с тостом — общий composable для публичных страниц
// (тот же, что в шапке ПК: успех/ошибка показываются одинаково).
const { copy: copyWithNotification } = useCopyFeedback()

function openEmail() {
  window.location.href = 'mailto:glavprofi@yandex.ru'
}

function handlePhoneClick(phoneNumber) {
  if (/Mobi|Android/i.test(navigator.userAgent)) {
    window.location.href = `tel:${phoneNumber.replace(/\D/g, '')}`
  } else {
    trackVisitorEvent('copy_phone', { source: 'footer' })
    copyWithNotification(phoneNumber, 'Телефон скопирован')
  }
}

function openConsentModal() {
  phoneError.value = !isCompleteRuPhone(phoneNumber.value)

  if (phoneError.value) {
    // 📊 Аналитика полей формы: ошибка валидации телефона (значение не отправляется)
    trackFormFieldError(FOOTER_FORM_SOURCE, 'phone', 'phone')
    notifications.error('Введите корректный номер телефона', 'Ошибка')
    return
  }

  showConsentModal.value = true
}

function acceptConsent() {
  showConsentModal.value = false
  submitForm()
}

async function submitForm() {
  isSubmitting.value = true

  // ✅ Формируем структурированные данные для бэкенда
  const formData = {
    name: '', // В футере нет поля имени
    phone: phoneNumber.value,
    comment: '',
    source: FOOTER_FORM_SOURCE, // 👈 Источник заявки для аналитики
    // Дублируем message для логов и обратной совместимости
    message: `📞 Заявка с футера:\n📱 Телефон: ${phoneNumber.value}`
  }

  try {
    const response = await fetch('/api/send-message', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(formData) // 👈 Отправляем объект
    })

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.statusMessage || result.description || 'Ошибка отправки')
    }

    // ✅ Успех
    notifications.success('Заявка отправлена! Мы перезвоним.', 'Успех')

    // Очистка поля
    phoneNumber.value = ''

    // Логируем статус каналов
    if (result.channels) {
      console.log('📊 Footer form status:', result.channels)
    }

  } catch (error) {
    console.error('Ошибка при отправке формы:', error)
    notifications.error('Не удалось отправить. Попробуйте позже.', 'Ошибка')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<style lang="scss" scoped>
// Переменные цветов
$primary-color: #00c3f5;
$background-color: #18191b;
$text-color: #ffffff;
$subtext-color: #bdc3c7;

.footer {
  background-color: $background-color;
  color: $text-color;
  padding: 40px 20px 20px;
  font-family: Arial, sans-serif;

  .footer-container {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    max-width: 1200px;
    margin: 0 auto;
    gap: 20px;

    @media (max-width: 768px) {
      flex-direction: column;
    }
  }

  .footer-title {
    font-size: 1.2rem;
    font-weight: bold;
    margin-bottom: 15px;
    color: $primary-color;
    // ⚠️ Эти два свойства раньше приходили от глобальных `h2/h3`
    // (app/assets/styles/index.scss: font-family Rubik, line-height 1.25).
    // Теги заменили на `div` ради оглавления страницы, поэтому свойства
    // перенесены сюда — иначе подписи колонок переехали бы на Arial из `.footer`.
    font-family: 'Rubik', sans-serif;
    line-height: 1.25;

    @media (max-width: 768px) {
      font-size: 1rem;
      text-align: center;
    }
  }

  .footer-text {
    font-size: 0.9rem;
    line-height: 1.5;
    margin-bottom: 15px;
    color: $subtext-color;

    @media (max-width: 768px) {
      text-align: center;
    }
  }

  .footer-details {
    list-style: none;
    padding: 0;
    margin: 0;

    li {
      font-size: 0.9rem;
      margin-bottom: 8px;
      color: $subtext-color;
      cursor: pointer;

      &:hover span {
        color: $primary-color;
      }
    }

    strong {
      color: $text-color;
    }

    span {
      color: $subtext-color;
      transition: color 0.3s ease;
    }
  }

  .footer-nav {
    list-style: none;
    padding: 0;
    margin: 0;
    font-weight: bold;

    li {
      margin-bottom: 10px;
    }

    a {
      color: $text-color;
      text-decoration: none;
      font-size: 0.9rem;
      transition: color 0.3s ease;

      &:hover {
        color: $primary-color;
      }
    }

    @media (max-width: 768px) {
      li {
        margin-bottom: 5px;
      }
    }
  }

  .social-icons {
    display: flex;
    align-items: center;
    gap: 1em;
    margin-top: 2em;

    .ico {
      color: $text-color;
      transition: color 0.3s ease;

      &:hover {
        color: $primary-color;
      }
    }

    @media (max-width: 768px) {
      justify-content: center;
    }
  }

  .footer-contact-form {
    display: flex;
    gap: 10px;
    max-width: 400px;
    margin: auto;

    input {
      flex: 1;
      padding: 5px 10px;
      border: 1px solid $subtext-color;
      border-radius: 5px;
      font-size: 0.9rem;
      outline: none;
      color: $text-color;
      background-color: $background-color;
      transition: all 0.3s ease;

      &::placeholder {
        color: $subtext-color;
      }

      &:focus {
        border-color: #00c3f5;
        box-shadow: 0 0 5px rgba(0, 195, 245, 0.5);
      }

      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }

    button {
      padding: 10px 15px;

      &:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    }

    .error-border {
      border-color: red !important;
    }

    @media (max-width: 768px) {
      flex-direction: column;
      width: 100%;

      input {
        width: 100%;
        padding: 8px;
      }

      button {
        width: 100%;
      }
    }
  }

  .footer-bottom {
    text-align: center;
    font-size: 0.8rem;
    color: $subtext-color;

    .footer-copyright {
      color: $text-color;
    }

    a {
      color: $primary-color;
      text-decoration: none;
      transition: color 0.3s ease;

      &:hover {
        color: #00c3f5;
      }
    }
  }
}
</style>