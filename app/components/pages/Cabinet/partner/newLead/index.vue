<!-- app/components/pages/Cabinet/partner/newLead/index.vue -->
<template>
  <div class="pnl">
    <header class="pnl-head">
      <h1 class="pnl-head__title">Передать клиента</h1>
      <p class="pnl-head__sub">
        Проверьте номер, заполните короткую карточку — дальше клиента ведём мы.
        Статус сделки появится в разделе «Сделки».
      </p>
    </header>

    <!-- Успех: лид принят -->
    <section v-if="createdLead" class="pnl-success">
      <div class="pnl-success__icon">
        <Icon name="mdi:check-circle-outline" size="40" />
      </div>
      <h2 class="pnl-success__title">Лид {{ createdLead.leadNumber }} принят</h2>
      <p class="pnl-success__text">
        Мы свяжемся с клиентом и возьмём его в работу. Дальше статус появится в разделе «Сделки».
      </p>
      <div class="pnl-success__actions">
        <NuxtLink to="/cabinet/partner" class="pnl-btn pnl-btn--dark">К сделкам</NuxtLink>
        <button type="button" class="pnl-btn pnl-btn--light" @click="resetForm">
          Передать ещё одного клиента
        </button>
      </div>
    </section>

    <form v-else class="pnl-card" novalidate @submit.prevent="submit">
      <!-- Шаг 1: контакт клиента и проверка номера -->
      <div class="pnl-block">
        <div class="pnl-block__eyebrow">Шаг 1 · Контакт клиента</div>

        <label class="pnl-label" for="pnl-phone">Телефон клиента *</label>
        <input
          id="pnl-phone"
          v-model="form.clientPhone"
          v-phone-format
          type="tel"
          class="pnl-input"
          :class="{ 'pnl-input--error': phoneStatus === 'found' || phoneStatus === 'error' }"
          placeholder="+7 (900) 000-00-00"
          autocomplete="off"
          @input="onPhoneInput"
        />

        <div v-if="phoneStatus === 'checking'" class="pnl-check pnl-check--checking">
          <span class="pnl-spinner" />
          <span>Проверяем номер…</span>
        </div>
        <div v-else-if="phoneStatus === 'free'" class="pnl-check pnl-check--free">
          <Icon name="mdi:check-circle-outline" size="18" />
          <span>Номер свободен — можно передавать.</span>
        </div>
        <div v-else-if="phoneStatus === 'found'" class="pnl-check pnl-check--found">
          <Icon name="mdi:alert-circle-outline" size="18" />
          <span>
            Этот номер уже есть в базе — повторная передача невозможна.
            Если считаете, что это ошибка, напишите вашему менеджеру.
          </span>
        </div>
        <div v-else-if="phoneStatus === 'error'" class="pnl-check pnl-check--found">
          <Icon name="mdi:alert-circle-outline" size="18" />
          <span>{{ phoneError || 'Не удалось проверить номер. Попробуйте позже.' }}</span>
        </div>
        <p v-else class="pnl-hint">
          Как только введёте номер полностью, проверим, не передан ли клиент ранее.
        </p>
      </div>

      <!-- Шаг 2: клиент, объект и задача -->
      <div class="pnl-block">
        <div class="pnl-block__eyebrow">Шаг 2 · Клиент и объект</div>

        <div class="pnl-field">
          <label class="pnl-label" for="pnl-name">Имя клиента или название компании *</label>
          <input
            id="pnl-name"
            v-model="form.clientName"
            type="text"
            class="pnl-input"
            placeholder="Например, ООО «Ромашка»"
            maxlength="255"
            @input="submitError = ''"
          />
        </div>

        <div class="pnl-grid">
          <div class="pnl-field">
            <label class="pnl-label" for="pnl-address">Адрес объекта</label>
            <input
              id="pnl-address"
              v-model="form.objectAddress"
              type="text"
              class="pnl-input"
              placeholder="ул. Первомайская, 45"
              maxlength="500"
            />
          </div>
          <div class="pnl-field">
            <label class="pnl-label" for="pnl-area">Площадь, м²</label>
            <input
              id="pnl-area"
              v-model="form.objectArea"
              type="text"
              inputmode="decimal"
              class="pnl-input"
              placeholder="120"
              maxlength="10"
            />
          </div>
        </div>

        <div class="pnl-field">
          <label class="pnl-label" for="pnl-desc">Что нужно клиенту</label>
          <textarea
            id="pnl-desc"
            v-model="form.description"
            class="pnl-input pnl-textarea"
            rows="4"
            maxlength="2000"
            placeholder="Например: открываем аптеку, помещение без отделки, нужна перепланировка и инженерия"
          />
          <div class="pnl-chips">
            <button
              v-for="chip in descriptionChips"
              :key="chip"
              type="button"
              class="pnl-chip"
              @click="addChip(chip)"
            >
              + {{ chip }}
            </button>
          </div>
          <p class="pnl-hint">Пары фраз достаточно — остальное уточним у клиента сами.</p>
        </div>

        <div class="pnl-field">
          <span class="pnl-label">Клиент знает, что вы рекомендуете ГлавПрофи?</span>
          <div class="pnl-radio-row">
            <label
              v-for="option in clientAwarenessOptions"
              :key="option.value"
              class="pnl-radio"
              :class="{ 'pnl-radio--active': form.clientAwareness === option.value }"
            >
              <input
                v-model="form.clientAwareness"
                type="radio"
                :value="option.value"
                name="clientAwareness"
              />
              <span>{{ option.label }}</span>
            </label>
          </div>
          <p v-if="clientAwarenessHint" class="pnl-hint">{{ clientAwarenessHint }}</p>
        </div>
      </div>

      <p v-if="submitError" class="pnl-error">{{ submitError }}</p>

      <div class="pnl-actions">
        <button type="submit" class="pnl-btn pnl-btn--dark pnl-btn--submit" :disabled="isSubmitDisabled">
          <span v-if="isSubmitting" class="pnl-spinner pnl-spinner--light" />
          <span>{{ isSubmitting ? 'Передаём…' : 'Передать клиента' }}</span>
        </button>
        <NuxtLink to="/cabinet/partner/check-phone" class="pnl-link">
          Сначала просто проверить номер
        </NuxtLink>
      </div>

      <p class="pnl-note">
        Клиент закрепляется за вами на 90 дней. Вознаграждение фиксированное — от 30 000 ₽,
        выплачивается одной суммой после первого платежа клиента.
      </p>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { navigateTo } from 'nuxt/app'
import { useAuthStore } from 'stores/auth'
import { useApi } from '~/composables/useApi'
import { useNotifications } from '~/composables/useNotifications'
import { usePartnerPhoneCheck } from '~/composables/usePartnerPhoneCheck'
import { formatRuPhone, isCompleteRuPhone } from 'shared/utils/phone'
import {
  PARTNER_LEAD_CLIENT_AWARENESS,
  PARTNER_LEAD_CLIENT_AWARENESS_LABELS,
  type PartnerLeadClientAwareness,
} from 'shared/constants/partners'
import type { PartnerLead, PartnerLeadCreatePayload } from '~/types/partners'

const authStore = useAuthStore()
const api = useApi()
const notifications = useNotifications()
const route = useRoute()

// ── Проверка номера (та же логика, что на странице «Проверить клиента») ──
const {
  status: phoneStatus,
  errorMessage: phoneError,
  check: checkPhone,
  reset: resetPhoneCheck,
} = usePartnerPhoneCheck()

const PHONE_CHECK_DEBOUNCE_MS = 400

const form = reactive({
  clientPhone: '',
  clientName: '',
  objectAddress: '',
  objectArea: '',
  description: '',
  // Знает ли клиент о рекомендации — см. shared/constants/partners.ts
  clientAwareness: 'aware' as PartnerLeadClientAwareness,
})

// Варианты ответа на вопрос «Клиент знает, что вы рекомендуете ГлавПрофи?»
const clientAwarenessOptions = PARTNER_LEAD_CLIENT_AWARENESS.map((value) => ({
  value,
  label: PARTNER_LEAD_CLIENT_AWARENESS_LABELS[value],
}))

// Пояснение под вариантами: что будет дальше при выбранном ответе
const clientAwarenessHint = computed(() => {
  switch (form.clientAwareness) {
    case 'not_warned':
      return 'Сначала свяжемся с вами, а уже потом — с клиентом.'
    case 'hidden':
      return 'Позвоним клиенту как обычно и не будем упоминать, что контакт передали вы.'
    default:
      return ''
  }
})

const descriptionChips = [
  'Отделка с нуля',
  'Перепланировка',
  'Ремонт под открытие',
  'Несколько помещений',
  'Срочно',
]

const isSubmitting = ref(false)
const submitError = ref('')
const createdLead = ref<PartnerLead | null>(null)

let checkTimer: ReturnType<typeof setTimeout> | null = null

function clearCheckTimer(): void {
  if (checkTimer) {
    clearTimeout(checkTimer)
    checkTimer = null
  }
}

/** Авто-проверка номера, когда он введён полностью (с небольшой задержкой) */
function schedulePhoneCheck(): void {
  clearCheckTimer()
  if (!isCompleteRuPhone(form.clientPhone)) {
    resetPhoneCheck()
    return
  }
  checkTimer = setTimeout(() => {
    checkTimer = null
    checkPhone(form.clientPhone)
  }, PHONE_CHECK_DEBOUNCE_MS)
}

function onPhoneInput(): void {
  submitError.value = ''
  schedulePhoneCheck()
}

function addChip(text: string): void {
  const current = form.description.trim()
  if (current.toLowerCase().includes(text.toLowerCase())) return
  form.description = (current ? `${current}; ${text}` : text).slice(0, 2000)
}

// Кнопку блокируем только на время отправки, проверки и когда номер уже занят:
// остальные ошибки (пустое имя и т.п.) показываем текстом над кнопкой.
const isSubmitDisabled = computed(
  () => isSubmitting.value || phoneStatus.value === 'checking' || phoneStatus.value === 'found'
)

async function submit(): Promise<void> {
  if (isSubmitting.value || phoneStatus.value === 'found') return
  submitError.value = ''

  const clientName = form.clientName.trim()
  if (!clientName) {
    submitError.value = 'Укажите имя клиента или название компании'
    return
  }

  if (!isCompleteRuPhone(form.clientPhone)) {
    submitError.value = 'Введите корректный номер телефона клиента'
    return
  }

  // Площадь необязательна, но если введена — должна быть положительным числом
  let objectArea: number | null = null
  const areaRaw = String(form.objectArea ?? '').trim().replace(',', '.')
  if (areaRaw) {
    const area = Number(areaRaw)
    if (!Number.isFinite(area) || area <= 0) {
      submitError.value = 'Укажите корректную площадь объекта в м²'
      return
    }
    objectArea = area
  }

  // Если автопроверка ещё не успела завершиться — проверяем номер прямо сейчас
  clearCheckTimer()
  if (phoneStatus.value !== 'free') {
    const result = await checkPhone(form.clientPhone)
    if (result === 'found') {
      submitError.value = 'Этот номер уже есть в базе — повторная передача невозможна'
      return
    }
    if (result !== 'free') {
      submitError.value = phoneError.value || 'Не удалось проверить номер. Попробуйте позже.'
      return
    }
  }

  isSubmitting.value = true
  try {
    const payload: PartnerLeadCreatePayload = {
      clientName,
      clientPhone: form.clientPhone.trim(),
      objectAddress: form.objectAddress.trim(),
      objectArea,
      description: form.description.trim(),
      clientAwareness: form.clientAwareness,
    }

    const created = await api.post<PartnerLead>('/api/partner/leads', payload)
    createdLead.value = created
    notifications.success(`Лид ${created.leadNumber} принят`)
  } catch (err) {
    const e = err as { data?: { statusMessage?: string }; message?: string }
    if (e?.data?.statusMessage?.includes('уже есть в базе')) {
      // Сервер подтвердил дубль (номер успели передать параллельно) — обновляем статус
      resetPhoneCheck()
      await checkPhone(form.clientPhone)
    }
    submitError.value =
      e?.data?.statusMessage || e?.message || 'Не удалось передать клиента. Попробуйте позже.'
  } finally {
    isSubmitting.value = false
  }
}

function resetForm(): void {
  createdLead.value = null
  submitError.value = ''
  form.clientPhone = ''
  form.clientName = ''
  form.objectAddress = ''
  form.objectArea = ''
  form.description = ''
  form.clientAwareness = 'aware'
  clearCheckTimer()
  resetPhoneCheck()
}

onMounted(async () => {
  if (authStore.isChecking) {
    await authStore.init().catch(() => {})
  }
  if (authStore.user?.role !== 'partner') {
    await navigateTo('/cabinet')
    return
  }

  // Переход со страницы «Проверить клиента»: номер уже введён — подставляем и проверяем
  const phoneFromQuery = typeof route.query.phone === 'string' ? route.query.phone : ''
  const formatted = phoneFromQuery ? formatRuPhone(phoneFromQuery) : ''
  if (formatted && isCompleteRuPhone(formatted)) {
    form.clientPhone = formatted
    schedulePhoneCheck()
  }
})

onBeforeUnmount(() => {
  clearCheckTimer()
})
</script>

<style lang="scss" scoped>
// Цвета — только из токенов темы кабинета партнёра
// (app/assets/styles/partner-theme.scss): светлая = как было, тёмная = как в админке.
.pnl {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.pnl-head {
  &__title {
    margin: 0;
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--pc-ink);
  }

  &__sub {
    margin: 8px 0 0;
    font-size: 14px;
    color: var(--pc-muted);
    max-width: 560px;
    line-height: 1.6;
  }
}

.pnl-card {
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: 18px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 22px;
  box-shadow: var(--pc-shadow);
}

.pnl-block {
  display: flex;
  flex-direction: column;
  gap: 10px;

  & + & {
    padding-top: 22px;
    border-top: 1px solid var(--pc-border-soft);
  }

  &__eyebrow {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--pc-muted);
  }
}

.pnl-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pnl-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--pc-ink);
}

.pnl-grid {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 14px;
}

.pnl-input {
  width: 100%;
  padding: 13px 15px;
  border: 1px solid var(--pc-border-input);
  border-radius: 11px;
  font: inherit;
  font-size: 16px;
  color: var(--pc-ink);
  background: var(--pc-input-bg);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &::placeholder { color: var(--pc-placeholder); }

  &:focus {
    outline: none;
    border-color: var(--pc-accent);
    box-shadow: 0 0 0 3px var(--pc-accent-ring);
  }

  &--error { border-color: var(--pc-danger); }
}

.pnl-textarea {
  resize: vertical;
  min-height: 110px;
  line-height: 1.5;
}

.pnl-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pnl-chip {
  padding: 7px 12px;
  border-radius: 100px;
  border: 1px solid var(--pc-border);
  background: var(--pc-input-bg);
  color: var(--pc-text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease;

  &:hover { border-color: var(--pc-accent); color: var(--pc-ink); }
}

.pnl-hint {
  margin: 0;
  font-size: 12px;
  color: var(--pc-muted);
  line-height: 1.5;
}

.pnl-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 11px 14px;
  border-radius: 11px;
  border: 1px solid transparent;
  font-size: 13px;
  line-height: 1.45;

  :deep(.icon) {
    flex-shrink: 0;
    margin-top: 1px;
  }

  &--checking {
    background: var(--pc-bg);
    border-color: var(--pc-border);
    color: var(--pc-text-secondary);
  }
  &--free {
    background: var(--pc-success-bg);
    border-color: var(--pc-success-border);
    color: var(--pc-success-text);
  }
  &--found {
    background: var(--pc-danger-bg);
    border-color: var(--pc-danger-border);
    color: var(--pc-danger-text);
  }
}

.pnl-radio-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.pnl-radio {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid var(--pc-border-input);
  border-radius: 11px;
  cursor: pointer;
  font-size: 13.5px;
  color: var(--pc-text-tertiary);
  transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;

  input { accent-color: var(--pc-accent); margin: 0; }

  &:hover { border-color: var(--pc-border-input-hover); }

  &--active {
    border-color: var(--pc-accent);
    background: var(--pc-accent-dim-soft);
    color: var(--pc-ink);
    font-weight: 600;
  }
}

.pnl-error {
  margin: 0;
  padding: 11px 14px;
  border-radius: 11px;
  background: var(--pc-danger-bg);
  border: 1px solid var(--pc-danger-border);
  color: var(--pc-danger);
  font-size: 13px;
  line-height: 1.45;
}

.pnl-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  padding-top: 4px;
}

.pnl-link {
  font-size: 13px;
  font-weight: 600;
  color: var(--pc-text-secondary);
  text-decoration: underline;
  text-underline-offset: 3px;

  &:hover { color: var(--pc-ink); }
}

.pnl-note {
  margin: 0;
  padding-top: 16px;
  border-top: 1px solid var(--pc-border-soft);
  font-size: 12.5px;
  color: var(--pc-muted);
  line-height: 1.55;
}

.pnl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 13px 22px;
  border-radius: 11px;
  border: 0;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  transition: transform 0.15s ease, opacity 0.15s ease, border-color 0.15s ease;

  &--dark {
    background: var(--pc-btn-primary-bg);
    color: var(--pc-btn-primary-text);

    &:hover:not(:disabled) {
      transform: translateY(-1px);
      color: var(--pc-btn-primary-text);
    }
  }

  &--light {
    background: var(--pc-btn-secondary-bg);
    border: 1px solid var(--pc-btn-secondary-border);
    color: var(--pc-btn-secondary-text);

    &:hover:not(:disabled) { border-color: var(--pc-accent); }
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.pnl-btn--submit {
  min-width: 190px;
}

.pnl-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(0, 195, 245, 0.35);
  border-top-color: var(--pc-accent);
  border-radius: 50%;
  animation: pnl-spin 0.7s linear infinite;
  flex-shrink: 0;

  &--light {
    border-color: rgba(255, 255, 255, 0.4);
    border-top-color: #fff;
  }
}

@keyframes pnl-spin {
  to { transform: rotate(360deg); }
}

.pnl-success {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: 18px;
  padding: 32px 28px;
  box-shadow: var(--pc-shadow);

  &__icon {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--pc-success-bg);
    color: var(--pc-success);
  }

  &__title {
    margin: 0;
    font-size: 24px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--pc-ink);
  }

  &__text {
    margin: 0;
    font-size: 14px;
    color: var(--pc-text-secondary);
    line-height: 1.6;
    max-width: 520px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 8px;
  }
}

@media (max-width: 640px) {
  .pnl-head__title { font-size: 24px; }
  .pnl-card { padding: 18px; }
  .pnl-grid { grid-template-columns: 1fr; }
  .pnl-btn--submit { width: 100%; }
  .pnl-actions { flex-direction: column; align-items: stretch; }
  .pnl-link { text-align: center; }
  .pnl-success { padding: 22px 18px; }
  .pnl-success__title { font-size: 20px; }
}
</style>
