// app/composables/usePartnerRegistration.ts
/**
 * Единое состояние самостоятельной регистрации партнёра на публичных страницах:
 * - модалка «Стать партнёром» на лендинге /partner (PartnerClosing);
 * - отдельная страница /partner/register (app/pages/partner/register.vue).
 *
 * Отправка — POST /api/partner/register: создаёт пользователя роли 'partner'
 * + профиль партнёра (логин, пароль, телефон обязателен).
 * После успеха выполняем обычный вход через authStore.login(): он ставит
 * cookie/права/сокет и уводит в /cabinet, откуда партнёр попадает в /cabinet/partner.
 *
 * Синглтон-состояние на уровне модуля (как в usePartnerLeadForm), чтобы форма
 * в модалке и на странице жила по одним правилам и не дублировала логику.
 */
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from 'stores/auth'
import { useNotifications } from '~/composables/useNotifications'
import { trackFormOpen } from '~/composables/visitor/trackerForms'
import { trackCtaClick } from '~/composables/visitor/trackerCta'
import { isCompleteRuPhone } from 'shared/utils/phone'
import {
  describePartnerLoginProblem,
  PARTNER_PASSWORD_MAX_LENGTH,
  PARTNER_PASSWORD_MIN_LENGTH
} from 'shared/utils/authIdentifier'

/** Подпись формы: одна и та же для form_open и form_submit */
export const PARTNER_REGISTER_FORM_SOURCE = 'Регистрация партнёра (/partner)'

/** Куда ведём после регистрации/входа партнёра */
export const PARTNER_CABINET_PATH = '/cabinet/partner'
export const PARTNER_LOGIN_PATH = `/login?redirect=${PARTNER_CABINET_PATH}`

/**
 * Одноразовый флаг «партнёр только что зарегистрировался» (sessionStorage).
 * Кабинет забирает его при первом открытии и показывает приветствие.
 * Надёжнее query-параметра: authStore.login() уводит в /cabinet, который сам
 * редиректит в /cabinet/partner и мог бы потерять query по пути.
 */
export const PARTNER_WELCOME_STORAGE_KEY = 'partner:welcome'

const isModalOpen = ref(false)
const isSubmitted = ref(false)
const isSubmitting = ref(false)

const form = reactive({
  login: '',
  password: '',
  passwordConfirm: '',
  phone: ''
})

const errors = reactive({
  login: '',
  password: '',
  passwordConfirm: '',
  phone: ''
})

function clearErrors(): void {
  errors.login = ''
  errors.password = ''
  errors.passwordConfirm = ''
  errors.phone = ''
}

function clearForm(): void {
  form.login = ''
  form.password = ''
  form.passwordConfirm = ''
  form.phone = ''
}

export function usePartnerRegistration() {
  const notifications = useNotifications()
  const authStore = useAuthStore()
  const router = useRouter()

  // 📊 Цель Метрики. $ym — обёртка с уже подставленным номером счётчика
  // (app/plugins/yandexMetrica.client.js). В dev её нет — отсюда проверка.
  function triggerYandexGoal(goal: string) {
    if (typeof window === 'undefined') return
    const $ym = window.$ym
    if (typeof $ym === 'function') {
      $ym('reachGoal', goal)
    }
  }

  function open() {
    // 📊 CTA: кнопки «Стать партнёром» в Hero и Closing-секции → форма регистрации
    trackCtaClick('Партнёрам — Стать партнёром', { target: PARTNER_REGISTER_FORM_SOURCE })
    // 📊 Открытие модальной формы (каждое открытие — отдельное событие)
    trackFormOpen(PARTNER_REGISTER_FORM_SOURCE)
    // Состояние синглтонное: после успешной регистрации и перехода в кабинет
    // сбрасываем «Кабинет создан», чтобы следующее открытие показало форму
    reset()
    isModalOpen.value = true
  }

  /** Сброс «успеха» и ошибок (форма снова готова к вводу) */
  function reset(): void {
    isSubmitted.value = false
    clearErrors()
  }

  /**
   * Автопоказ формы — окно открывается само (посетитель долистал лендинг
   * до конца, см. usePartnerEndPopup). Клика по CTA не было, поэтому
   * trackCtaClick не отправляем; фиксируем только открытие формы.
   */
  function openAuto(): void {
    if (isModalOpen.value) return
    reset()
    trackFormOpen(PARTNER_REGISTER_FORM_SOURCE)
    isModalOpen.value = true
  }

  function close() {
    isModalOpen.value = false

    window.setTimeout(() => {
      isSubmitted.value = false
      clearErrors()
    }, 300)
  }

  /** Клиентская валидация. Возвращает true, если можно отправлять. */
  function validate(): boolean {
    clearErrors()

    const loginProblem = describePartnerLoginProblem(form.login)
    if (loginProblem) errors.login = loginProblem

    if (form.password.length < PARTNER_PASSWORD_MIN_LENGTH) {
      errors.password = `Пароль должен содержать минимум ${PARTNER_PASSWORD_MIN_LENGTH} символов`
    } else if (form.password.length > PARTNER_PASSWORD_MAX_LENGTH) {
      errors.password = `Пароль должен содержать не более ${PARTNER_PASSWORD_MAX_LENGTH} символов`
    }

    if (!errors.password && form.passwordConfirm !== form.password) {
      errors.passwordConfirm = 'Пароли не совпадают'
    }

    if (!isCompleteRuPhone(form.phone)) {
      errors.phone = 'Введите номер телефона полностью'
    }

    const hasErrors = Boolean(errors.login || errors.password || errors.passwordConfirm || errors.phone)

    if (hasErrors) {
      notifications.error('Проверьте правильность заполнения полей')
      return false
    }

    return true
  }

  async function submit() {
    if (isSubmitting.value) return
    if (!validate()) return

    const loginValue = form.login.trim()
    const passwordValue = form.password
    const phoneValue = form.phone.trim()

    isSubmitting.value = true

    try {
      const response = await fetch('/api/partner/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          login: loginValue,
          password: passwordValue,
          phone: phoneValue,
          partnerType: 'realtor'
        })
      })

      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.statusMessage || result.message || 'Не удалось создать кабинет')
      }

      // ✅ Кабинет создан: показываем «готово» и сразу входим
      isSubmitted.value = true
      triggerYandexGoal('FORM_SUBMITTED')
      notifications.success('Кабинет партнёра создан!')
      clearForm()

      // Метка «только что из регистрации» — кабинет покажет приветствие один раз
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(PARTNER_WELCOME_STORAGE_KEY, '1')
        } catch {
          // приватный режим / запрет storage — приветствие просто не покажем
        }
      }

      try {
        // authStore.login сам ставит cookie/права/сокет и уводит в /cabinet
        // (для роли 'partner' /cabinet сразу перенаправляет в /cabinet/partner).
        await authStore.login({ login: loginValue, password: passwordValue })
        isModalOpen.value = false
      } catch {
        // Регистрация прошла, но авто-вход не удался — отправляем на форму входа
        await router.replace(PARTNER_LOGIN_PATH)
      }
    } catch (error: any) {
      console.error('Ошибка регистрации партнёра:', error)
      notifications.error(error?.message || 'Не удалось создать кабинет. Попробуйте позже.')
      triggerYandexGoal('FORM_ERROR')
    } finally {
      isSubmitting.value = false
    }
  }

  return {
    // состояние
    isModalOpen,
    isSubmitted,
    isSubmitting,
    form,
    errors,
    // методы
    open,
    openAuto,
    close,
    submit,
    validate,
    reset
  }
}
