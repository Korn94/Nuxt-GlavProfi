<!-- app/components/pages/Cabinet/Contractors/ContractorForm.vue -->
<template>
  <div class="contractor-form">

    <!-- ═══════════════════════════ FORM FIELDS ═════════════════════ -->
    <div class="form-grid">

      <!-- Имя -->
      <div class="form-field form-field--full">
        <label class="form-field__label">Имя <span class="form-field__req">*</span></label>
        <input 
          v-model="form.name" 
          type="text" 
          class="form-field__input"
          :class="{ 'form-field__input--error': errors.name }"
          placeholder="ФИО или название организации"
          @input="clearError('name')"
        />
        <span v-if="errors.name" class="form-field__error">{{ errors.name }}</span>
      </div>

      <!-- Телефон -->
      <div class="form-field">
        <label class="form-field__label">Телефон</label>
        <input 
          v-model="form.phone" 
          v-phone-format
          type="tel" 
          class="form-field__input"
          placeholder="+7 (999) 123-45-67"
          @input="clearError('phone')"
        />
        <span v-if="errors.phone" class="form-field__error">{{ errors.phone }}</span>
      </div>

      <!-- 🔧 Баланс — только для просмотра (рассчитывается автоматически) -->
      <div class="form-field">
        <label class="form-field__label">Баланс</label>
        <div class="balance-readonly">
          <span :class="['balance-readonly__value', getBalanceClass(form.balance)]">
            {{ formatCurrency(form.balance) }}
          </span>
          <span class="balance-readonly__hint">
            <Icon name="mdi:calculator" size="11" />
            Рассчитывается автоматически
          </span>
        </div>
      </div>

      <!-- ✅ Переключатель «Активен» -->
      <div class="form-field">
        <label class="form-field__label">Статус</label>
        <label class="toggle">
          <input 
            type="checkbox" 
            v-model="form.isActive" 
            class="toggle__input"
          />
          <span class="toggle__track">
            <span class="toggle__thumb" />
          </span>
          <span class="toggle__label">{{ form.isActive ? 'Активен' : 'В архиве' }}</span>
        </label>
      </div>

    </div>

    <!-- Комментарий -->
    <div class="form-field form-field--full">
      <label class="form-field__label">Заметка</label>
      <textarea 
        v-model="form.comment" 
        class="form-field__input form-field__input--textarea"
        placeholder="Дополнительная информация о контрагенте..."
        rows="3"
        @input="clearError('comment')"
      />
      <span v-if="errors.comment" class="form-field__error">{{ errors.comment }}</span>
    </div>

    <!-- 🧾 Реквизиты подрядчика (только для типа subcontractor) -->
    <div v-if="isSubcontractor" class="requisites">
      <div class="requisites__header">
        <Icon name="mdi:file-document-outline" size="14" />
        <span>Реквизиты для бухгалтерии</span>
      </div>

      <div class="form-grid">
        <!-- E-mail -->
        <div class="form-field">
          <label class="form-field__label">E-mail</label>
          <input
            v-model="form.email"
            type="email"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.email }"
            placeholder="buh@example.ru"
            autocomplete="off"
            @input="clearError('email')"
          />
          <span v-if="errors.email" class="form-field__error">{{ errors.email }}</span>
        </div>

        <!-- Форма юрлица -->
        <div class="form-field">
          <label class="form-field__label">Форма</label>
          <select v-model="form.legalForm" class="form-field__input">
            <option :value="null">— Не выбрано —</option>
            <option v-for="lf in legalForms" :key="lf.value" :value="lf.value">{{ lf.label }}</option>
          </select>
        </div>

        <!-- Полное наименование -->
        <div class="form-field form-field--full">
          <label class="form-field__label">Полное наименование</label>
          <input
            v-model="form.fullName"
            type="text"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.fullName }"
            placeholder="ООО «Ромашка»"
            autocomplete="off"
            @input="clearError('fullName')"
          />
          <span v-if="errors.fullName" class="form-field__error">{{ errors.fullName }}</span>
        </div>

        <!-- ИНН + автозаполнение по DaData -->
        <div class="form-field">
          <label class="form-field__label">ИНН</label>
          <div class="inn-row">
            <input
              v-model="form.inn"
              type="text"
              inputmode="numeric"
              maxlength="12"
              class="form-field__input"
              :class="{ 'form-field__input--error': errors.inn }"
              placeholder="10 или 12 цифр"
              autocomplete="off"
              @input="clearError('inn')"
            />
            <button
              type="button"
              class="lookup-btn"
              :disabled="lookupLoading || !form.inn"
              title="Заполнить реквизиты по ИНН (DaData)"
              @click="lookupByInn"
            >
              <Icon
                :name="lookupLoading ? 'mdi:loading' : 'mdi:cloud-search-outline'"
                size="15"
                :class="{ spin: lookupLoading }"
              />
            </button>
          </div>
          <span v-if="errors.inn" class="form-field__error">{{ errors.inn }}</span>
          <span v-if="lookupError" class="form-field__error">{{ lookupError }}</span>
        </div>

        <!-- КПП -->
        <div class="form-field">
          <label class="form-field__label">КПП</label>
          <input
            v-model="form.kpp"
            type="text"
            inputmode="numeric"
            maxlength="9"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.kpp }"
            placeholder="9 цифр"
            autocomplete="off"
            @input="clearError('kpp')"
          />
          <span v-if="errors.kpp" class="form-field__error">{{ errors.kpp }}</span>
        </div>

        <!-- ОГРН / ОГРНИП -->
        <div class="form-field">
          <label class="form-field__label">ОГРН / ОГРНИП</label>
          <input
            v-model="form.ogrn"
            type="text"
            inputmode="numeric"
            maxlength="15"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.ogrn }"
            placeholder="13 или 15 цифр"
            autocomplete="off"
            @input="clearError('ogrn')"
          />
          <span v-if="errors.ogrn" class="form-field__error">{{ errors.ogrn }}</span>
        </div>

        <!-- Юридический адрес -->
        <div class="form-field form-field--full">
          <label class="form-field__label">Юридический адрес</label>
          <textarea
            v-model="form.legalAddress"
            class="form-field__input form-field__input--textarea"
            placeholder="Индекс, город, улица, дом..."
            rows="2"
            @input="clearError('legalAddress')"
          />
          <span v-if="errors.legalAddress" class="form-field__error">{{ errors.legalAddress }}</span>
        </div>

        <!-- Подписант: должность -->
        <div class="form-field">
          <label class="form-field__label">Должность подписанта</label>
          <input
            v-model="form.signatoryPost"
            type="text"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.signatoryPost }"
            placeholder="Генеральный директор"
            autocomplete="off"
            @input="clearError('signatoryPost')"
          />
          <span v-if="errors.signatoryPost" class="form-field__error">{{ errors.signatoryPost }}</span>
        </div>

        <!-- Подписант: ФИО -->
        <div class="form-field">
          <label class="form-field__label">ФИО подписанта</label>
          <input
            v-model="form.signatoryName"
            type="text"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.signatoryName }"
            placeholder="Иванов Иван Иванович"
            autocomplete="off"
            @input="clearError('signatoryName')"
          />
          <span v-if="errors.signatoryName" class="form-field__error">{{ errors.signatoryName }}</span>
        </div>

        <!-- Банк -->
        <div class="form-field form-field--full">
          <label class="form-field__label">Банк</label>
          <input
            v-model="form.bankName"
            type="text"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.bankName }"
            placeholder="ПАО Сбербанк"
            autocomplete="off"
            @input="clearError('bankName')"
          />
          <span v-if="errors.bankName" class="form-field__error">{{ errors.bankName }}</span>
        </div>

        <!-- БИК -->
        <div class="form-field">
          <label class="form-field__label">БИК</label>
          <input
            v-model="form.bankBik"
            type="text"
            inputmode="numeric"
            maxlength="9"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.bankBik }"
            placeholder="9 цифр"
            autocomplete="off"
            @input="clearError('bankBik')"
          />
          <span v-if="errors.bankBik" class="form-field__error">{{ errors.bankBik }}</span>
        </div>

        <!-- Расчётный счёт -->
        <div class="form-field">
          <label class="form-field__label">Расчётный счёт</label>
          <input
            v-model="form.bankAccount"
            type="text"
            inputmode="numeric"
            maxlength="20"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.bankAccount }"
            placeholder="20 цифр"
            autocomplete="off"
            @input="clearError('bankAccount')"
          />
          <span v-if="errors.bankAccount" class="form-field__error">{{ errors.bankAccount }}</span>
        </div>

        <!-- Корр. счёт -->
        <div class="form-field form-field--full">
          <label class="form-field__label">Корр. счёт</label>
          <input
            v-model="form.bankCorrAccount"
            type="text"
            inputmode="numeric"
            maxlength="20"
            class="form-field__input"
            :class="{ 'form-field__input--error': errors.bankCorrAccount }"
            placeholder="20 цифр"
            autocomplete="off"
            @input="clearError('bankCorrAccount')"
          />
          <span v-if="errors.bankCorrAccount" class="form-field__error">{{ errors.bankCorrAccount }}</span>
        </div>
      </div>
    </div>

    <!-- Сообщение об ошибке формы -->
    <div v-if="errors.form" class="form-error">
      <Icon name="mdi:alert-circle-outline" size="14" />
      {{ errors.form }}
    </div>

    <!-- Информация о создании/обновлении (только при редактировании) -->
    <div v-if="contractor && contractor.createdAt" class="form-meta">
      <span class="form-meta__item">
        <Icon name="mdi:calendar-outline" size="12" />
        Создан: {{ formatDate(contractor.createdAt) }}
      </span>
      <span v-if="contractor.updatedAt" class="form-meta__item">
        <Icon name="mdi:pencil-outline" size="12" />
        Изменён: {{ formatDate(contractor.updatedAt) }}
      </span>
    </div>

  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type {
  ContractorType,
  ContractorDTO,
  ContractorCreateInput,
  ContractorUpdateInput,
  SubcontractorLegalForm
} from '~/types/contractors'
import { SUBCONTRACTOR_LEGAL_FORMS } from '~/types/contractors'

const props = defineProps<{
  contractor?: ContractorDTO | null
  type: ContractorType
}>()

const emit = defineEmits<{
  'update:form': [value: ContractorCreateInput | ContractorUpdateInput]
  'submit': []
}>()

// ── Состояние ───────────────────────────────────────────────────────
const form = ref<{
  name: string
  phone: string | null
  email: string | null
  comment: string | null
  balance: string
  isActive: boolean
  // 🧾 Реквизиты подрядчика (заполняются только для типа subcontractor)
  legalForm: SubcontractorLegalForm | null
  fullName: string | null
  inn: string | null
  kpp: string | null
  ogrn: string | null
  legalAddress: string | null
  signatoryPost: string | null
  signatoryName: string | null
  bankName: string | null
  bankBik: string | null
  bankAccount: string | null
  bankCorrAccount: string | null
}>({
  name: '',
  phone: null,
  email: null,
  comment: null,
  balance: '0.00',
  isActive: true,
  legalForm: null,
  fullName: null,
  inn: null,
  kpp: null,
  ogrn: null,
  legalAddress: null,
  signatoryPost: null,
  signatoryName: null,
  bankName: null,
  bankBik: null,
  bankAccount: null,
  bankCorrAccount: null
})

const errors = ref<Record<string, string>>({})

// ── Подрядчик (реквизиты) ───────────────────────────────────────────
const isSubcontractor = computed(() => props.type === 'subcontractor')
const legalForms = SUBCONTRACTOR_LEGAL_FORMS
const lookupLoading = ref(false)
const lookupError = ref<string | null>(null)

// ── Инициализация ───────────────────────────────────────────────────
watch(
  () => props.contractor,
  (contractor) => {
    if (contractor) {
      form.value = {
        name: contractor.name,
        phone: contractor.phone || null,
        email: contractor.email || null,
        comment: contractor.comment || null,
        balance: String(contractor.balance),
        isActive: contractor.isActive ?? true,
        legalForm: contractor.legalForm || null,
        fullName: contractor.fullName || null,
        inn: contractor.inn || null,
        kpp: contractor.kpp || null,
        ogrn: contractor.ogrn || null,
        legalAddress: contractor.legalAddress || null,
        signatoryPost: contractor.signatoryPost || null,
        signatoryName: contractor.signatoryName || null,
        bankName: contractor.bankName || null,
        bankBik: contractor.bankBik || null,
        bankAccount: contractor.bankAccount || null,
        bankCorrAccount: contractor.bankCorrAccount || null
      }
    } else {
      resetForm()
    }
  },
  { immediate: true }
)

// ── Вспомогательные функции ─────────────────────────────────────────
function formatCurrency(amount: string | number): string {
  const num = parseFloat(String(amount)) || 0
  return num.toLocaleString('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: 0
  })
}

function getBalanceClass(balance: string | number): string {
  const num = parseFloat(String(balance))
  if (num > 0) return 'balance-readonly__value--positive'
  if (num < 0) return 'balance-readonly__value--negative'
  return 'balance-readonly__value--neutral'
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '—'
  try {
    const date = new Date(dateStr)
    return date.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return '—'
  }
}

function clearError(field: string) {
  if (errors.value[field]) {
    delete errors.value[field]
  }
}

function resetForm() {
  form.value = {
    name: '',
    phone: null,
    email: null,
    comment: null,
    balance: '0.00',
    isActive: true,
    legalForm: null,
    fullName: null,
    inn: null,
    kpp: null,
    ogrn: null,
    legalAddress: null,
    signatoryPost: null,
    signatoryName: null,
    bankName: null,
    bankBik: null,
    bankAccount: null,
    bankCorrAccount: null
  }
  errors.value = {}
  lookupError.value = null
}

// ── Валидация ───────────────────────────────────────────────────────
function validateDigits(field: 'inn' | 'kpp' | 'ogrn' | 'bankBik' | 'bankAccount' | 'bankCorrAccount', value: string | null, lengths: number[], label: string) {
  const str = (value || '').trim()
  if (!str) return
  if (!/^\d+$/.test(str) || !lengths.includes(str.length)) {
    errors.value[field] = `${label} — ${lengths.join(' или ')} цифр`
  }
}

function validate(): boolean {
  errors.value = {}

  if (!form.value.name || form.value.name.trim().length === 0) {
    errors.value.name = 'Имя обязательно'
  } else if (form.value.name.length > 255) {
    errors.value.name = 'Имя не может быть длиннее 255 символов'
  }

  if (form.value.phone && form.value.phone.length > 255) {
    errors.value.phone = 'Телефон не может быть длиннее 255 символов'
  }

  if (form.value.comment && form.value.comment.length > 1000) {
    errors.value.comment = 'Комментарий не может быть длиннее 1000 символов'
  }

  // 🧾 Реквизиты подрядчика (все поля необязательны, но если заполнены — проверяем формат)
  if (isSubcontractor.value) {
    validateDigits('inn', form.value.inn, [10, 12], 'ИНН')
    validateDigits('kpp', form.value.kpp, [9], 'КПП')
    validateDigits('ogrn', form.value.ogrn, [13, 15], 'ОГРН')
    validateDigits('bankBik', form.value.bankBik, [9], 'БИК')
    validateDigits('bankAccount', form.value.bankAccount, [20], 'Расчётный счёт')
    validateDigits('bankCorrAccount', form.value.bankCorrAccount, [20], 'Корр. счёт')

    const email = (form.value.email || '').trim()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.value.email = 'Некорректный e-mail'
    }
  }

  return Object.keys(errors.value).length === 0
}

// ── Автозаполнение реквизитов по ИНН (DaData) ───────────────────────
async function lookupByInn() {
  const query = (form.value.inn || '').trim()
  if (!query) return

  lookupLoading.value = true
  lookupError.value = null

  try {
    const res = await $fetch<{
      buyer?: {
        name?: string
        fullName?: string
        inn?: string
        kpp?: string | null
        ogrn?: string | null
        address?: string | null
        managementName?: string | null
        managementPost?: string | null
      }
    }>('/api/dadata/party', { method: 'POST', body: { query } })

    const buyer = res?.buyer
    if (!buyer) {
      lookupError.value = 'Реквизиты не найдены'
      return
    }

    if (buyer.name && !form.value.name.trim()) form.value.name = buyer.name
    if (buyer.fullName) form.value.fullName = buyer.fullName
    if (buyer.inn) form.value.inn = buyer.inn
    if (buyer.kpp) form.value.kpp = buyer.kpp
    if (buyer.ogrn) form.value.ogrn = buyer.ogrn
    if (buyer.address) form.value.legalAddress = buyer.address
    if (buyer.managementPost) form.value.signatoryPost = buyer.managementPost
    if (buyer.managementName) form.value.signatoryName = buyer.managementName
  } catch (err: any) {
    lookupError.value = err?.data?.message || 'Не удалось получить реквизиты'
  } finally {
    lookupLoading.value = false
  }
}

// ── Отправка ────────────────────────────────────────────────────────
function handleSubmit() {
  if (!validate()) return

  // 🔧 Исключаем balance из данных — он рассчитывается автоматически
  const { balance, ...dataWithoutBalance } = form.value
  
  const data: ContractorCreateInput & { isActive?: boolean } = {
    name: dataWithoutBalance.name.trim(),
    phone: dataWithoutBalance.phone || null,
    comment: dataWithoutBalance.comment || null,
    isActive: dataWithoutBalance.isActive
  }

  // 🧾 Подрядчик: реквизиты + e-mail уходят только для типа subcontractor
  if (isSubcontractor.value) {
    Object.assign(data, {
      email: dataWithoutBalance.email || null,
      legalForm: dataWithoutBalance.legalForm || null,
      fullName: dataWithoutBalance.fullName || null,
      inn: dataWithoutBalance.inn || null,
      kpp: dataWithoutBalance.kpp || null,
      ogrn: dataWithoutBalance.ogrn || null,
      legalAddress: dataWithoutBalance.legalAddress || null,
      signatoryPost: dataWithoutBalance.signatoryPost || null,
      signatoryName: dataWithoutBalance.signatoryName || null,
      bankName: dataWithoutBalance.bankName || null,
      bankBik: dataWithoutBalance.bankBik || null,
      bankAccount: dataWithoutBalance.bankAccount || null,
      bankCorrAccount: dataWithoutBalance.bankCorrAccount || null
    })
  }

  emit('update:form', data)
  emit('submit')
}

// ── Expose для родителя ────────────────────────────────────────────
defineExpose({
  form: computed(() => form.value),
  validate,
  resetForm,
  handleSubmit
})
</script>

<style lang="scss" scoped>
.contractor-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

// ── Сетка формы ────────────────────────────────────────────────────
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;

  @media (max-width: 700px) {
    grid-template-columns: 1fr;
  }
}

// ── Поле формы ────────────────────────────────────────────────────
.form-field {
  display: flex;
  flex-direction: column;
  gap: 5px;

  &--full {
    grid-column: 1 / -1;
  }

  &__label {
    font-size: var(--crm-text-sm);
    font-weight: 500;
    color: var(--crm-text-secondary);
  }

  &__req {
    color: var(--crm-danger);
  }

  &__input {
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-md);
    font-family: var(--crm-font-sans);
    padding: 9px 12px;
    outline: none;
    transition: var(--crm-transition);
    width: 100%;

    &::placeholder {
      color: var(--crm-text-disabled);
    }

    &:focus {
      border-color: var(--crm-accent);
      box-shadow: 0 0 0 3px var(--crm-accent-dim);
    }

    &--error {
      border-color: var(--crm-danger);

      &:focus {
        box-shadow: 0 0 0 3px var(--crm-danger-dim);
      }
    }

    &--textarea {
      resize: vertical;
      min-height: 80px;
      font-family: var(--crm-font-sans);
    }

    color-scheme: dark;
  }

  &__error {
    font-size: var(--crm-text-xs);
    color: var(--crm-danger);
    margin-top: 2px;
  }
}

// 🔧 Баланс только для просмотра
.balance-readonly {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px 12px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);

  &__value {
    font-size: var(--crm-text-md);
    font-weight: 700;
    font-family: var(--crm-font-mono);

    &--positive {
      color: var(--crm-success);
    }

    &--negative {
      color: var(--crm-danger);
    }

    &--neutral {
      color: var(--crm-text-primary);
    }
  }

  &__hint {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    font-style: italic;
  }
}

// ✅ Переключатель «Активен»
.toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  user-select: none;

  &__input {
    display: none;
  }

  &__track {
    position: relative;
    width: 44px;
    height: 24px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border-hover);
    border-radius: 12px;
    transition: var(--crm-transition);
    flex-shrink: 0;

    &::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 18px;
      height: 18px;
      background: var(--crm-text-muted);
      border-radius: 50%;
      transition: var(--crm-transition);
    }
  }

  &__thumb {
    display: none;
  }

  &__label {
    font-size: var(--crm-text-sm);
    font-weight: 500;
    color: var(--crm-text-secondary);
  }

  // Состояние: включено
  &__input:checked + &__track {
    background: var(--crm-success-dim);
    border-color: rgba(61, 214, 140, 0.3);

    &::after {
      left: calc(100% - 20px);
      background: var(--crm-success);
    }
  }

  &__input:checked ~ &__label {
    color: var(--crm-success);
  }
}

// ── 🧾 Реквизиты подрядчика ───────────────────────────────────────
.requisites {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);

  &__header {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-secondary);
  }
}

.inn-row {
  display: flex;
  gap: 8px;

  .form-field__input {
    flex: 1;
    min-width: 0;
  }
}

.lookup-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  flex-shrink: 0;
  background: var(--crm-accent-dim);
  border: 1px solid var(--crm-accent-border);
  border-radius: var(--crm-radius-md);
  color: var(--crm-accent);
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover:not(:disabled) {
    background: rgba(0, 195, 245, 0.25);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

// ── Ошибка формы ──────────────────────────────────────────────────
.form-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  background: var(--crm-danger-dim);
  border: 1px solid rgba(242, 95, 92, 0.3);
  border-radius: var(--crm-radius-md);
  color: var(--crm-danger);
  font-size: var(--crm-text-sm);
}

// ── Метаинформация ────────────────────────────────────────────────
.form-meta {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: var(--crm-bg-elevated);
  border-radius: var(--crm-radius-md);
  border: 1px solid var(--crm-border);
}

.form-meta__item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
  font-family: var(--crm-font-mono);
}

// ── Responsive ────────────────────────────────────────────────────
@media (max-width: 700px) {
  .form-grid {
    grid-template-columns: 1fr;
  }

  .form-field {
    &--full {
      grid-column: 1;
    }
  }
}
</style>