<!-- app/components/pages/Cabinet/Objects/SubcontractAgreementModal.vue -->
<template>
  <PagesCabinetUiModal
    :visible="show"
    :title="agreement ? 'Договор субподряда' : 'Добавить подрядчика'"
    size="md"
    closable
    @update:visible="show = $event"
  >
    <div class="modal-form">
      <div v-if="errorMessage" class="form-error">{{ errorMessage }}</div>

      <div class="field">
        <label class="field__label">Подрядчик <span class="field__req">*</span></label>
        <select v-model="form.subcontractorId" class="field__input" :disabled="loadingContractors">
          <option :value="null">— Выберите подрядчика —</option>
          <option v-for="item in contractors" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
        <span v-if="contractorsError" class="field__hint">{{ contractorsError }}</span>
        <span v-else-if="!loadingContractors && !contractors.length" class="field__hint">
          Активных подрядчиков нет — добавьте их в разделе «Сотрудники» → «Подрядчик».
        </span>
      </div>

      <div class="field-row">
        <div class="field field--grow">
          <label class="field__label">Номер договора</label>
          <input v-model="form.number" type="text" class="field__input" maxlength="100" placeholder="Например: 12/СП" />
        </div>
        <div class="field field--grow">
          <label class="field__label">Дата договора</label>
          <input v-model="form.agreementDate" type="date" class="field__input" />
        </div>
      </div>

      <div class="field-row">
        <div class="field field--grow">
          <label class="field__label">Сумма договора, ₽</label>
          <input v-model="form.amount" type="number" min="0" step="0.01" class="field__input" placeholder="0" />
        </div>
        <div class="field field--grow">
          <label class="field__label">Статус</label>
          <select v-model="form.status" class="field__input">
            <option v-for="status in SUBCONTRACT_AGREEMENT_STATUSES" :key="status" :value="status">
              {{ SUBCONTRACT_AGREEMENT_STATUS_LABELS[status] }}
            </option>
          </select>
        </div>
      </div>

      <div class="field">
        <label class="field__label">Предмет договора (объём работ)</label>
        <textarea
          v-model="form.subject"
          class="field__input field__input--textarea"
          rows="3"
          placeholder="Например: демонтаж и монтаж перегородок, 2 этаж"
        />
      </div>

      <div class="field">
        <label class="field__label">Комментарий</label>
        <textarea v-model="form.comment" class="field__input field__input--textarea" rows="2" />
      </div>

      <div class="field__hint">
        Все поля, кроме подрядчика, необязательны — их можно заполнить позже.
      </div>
    </div>

    <template #footer>
      <button class="crm-btn crm-btn--ghost" type="button" @click="close">Отмена</button>
      <button class="crm-btn crm-btn--accent" type="button" :disabled="saving" @click="submit">
        {{ saving ? 'Сохранение...' : agreement ? 'Сохранить' : 'Добавить' }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { useApi } from '~/composables/useApi'
import { toMskDayKey } from 'shared/utils/objectDates'
import {
  SUBCONTRACT_AGREEMENT_STATUSES,
  SUBCONTRACT_AGREEMENT_STATUS_LABELS
} from 'shared/utils/subcontractAgreement'

const props = defineProps<{
  modelValue: boolean
  objectId: number
  /** Договор для редактирования (null/undefined — создание) */
  agreement?: any | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const api = useApi()

const show = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

// ── Подрядчики (справочник контрагентов типа subcontractor) ─────────
const contractors = ref<any[]>([])
const loadingContractors = ref(false)
const contractorsError = ref('')

// ── Форма ────────────────────────────────────────────────────────────
const saving = ref(false)
const errorMessage = ref('')

const form = reactive({
  subcontractorId: null as number | null,
  number: '',
  agreementDate: '',
  amount: '' as string | number,
  status: 'draft' as string,
  subject: '',
  comment: ''
})

function resetForm() {
  errorMessage.value = ''
  const src = props.agreement

  if (src) {
    form.subcontractorId = Number(src.subcontractorId) || null
    form.number = src.number || ''
    // В БД дата хранится как DATETIME МСК → в <input type="date"> нужен 'YYYY-MM-DD'
    form.agreementDate = toMskDayKey(src.agreementDate)
    form.amount = Number(src.amount) ? Number(src.amount) : ''
    form.status = src.status || 'draft'
    form.subject = src.subject || ''
    form.comment = src.comment || ''
  } else {
    form.subcontractorId = null
    form.number = ''
    form.agreementDate = ''
    form.amount = ''
    form.status = 'draft'
    form.subject = ''
    form.comment = ''
  }
}

async function loadContractors() {
  loadingContractors.value = true
  contractorsError.value = ''
  try {
    const response = await api.get<any>('/api/contractors/subcontractor')
    const list = response?.contractors || response || []
    contractors.value = Array.isArray(list) ? list : []
  } catch (e) {
    console.error('[Подрядчики] Ошибка загрузки списка подрядчиков:', e)
    contractorsError.value = 'Не удалось загрузить список подрядчиков'
  } finally {
    loadingContractors.value = false
  }
}

async function submit() {
  if (!form.subcontractorId) {
    errorMessage.value = 'Выберите подрядчика'
    return
  }

  saving.value = true
  errorMessage.value = ''

  try {
    const payload = {
      subcontractorId: form.subcontractorId,
      number: form.number.trim() || null,
      agreementDate: form.agreementDate || null,
      amount: form.amount === '' ? 0 : form.amount,
      status: form.status,
      subject: form.subject.trim() || null,
      comment: form.comment.trim() || null
    }

    if (props.agreement?.id) {
      await api.put(`/api/objects/subcontract-agreements/${props.agreement.id}`, payload)
    } else {
      await api.post(`/api/objects/${props.objectId}/subcontract-agreements`, payload)
    }

    emit('saved')
    close()
  } catch (e: any) {
    console.error('[Подрядчики] Ошибка сохранения договора:', e)
    errorMessage.value = e?.data?.message || e?.data?.statusMessage || 'Не удалось сохранить договор субподряда'
  } finally {
    saving.value = false
  }
}

function close() {
  show.value = false
}

watch(
  () => props.modelValue,
  (value) => {
    if (value) {
      resetForm()
      loadContractors()
    }
  }
)
</script>

<style lang="scss" scoped>
.modal-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field-row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;

  &--grow {
    flex: 1;
    min-width: 140px;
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
    padding: 8px 12px;
    outline: none;
    transition: var(--crm-transition);
    width: 100%;
    color-scheme: dark;

    &::placeholder {
      color: var(--crm-text-disabled);
    }

    &:focus {
      border-color: var(--crm-accent);
      box-shadow: 0 0 0 3px var(--crm-accent-dim);
    }

    &:disabled {
      opacity: .65;
      cursor: not-allowed;
    }

    &--textarea {
      resize: vertical;
      min-height: 60px;
    }

    option {
      background: var(--crm-bg-elevated);
      color: var(--crm-text-primary);
    }
  }
}

.field__hint {
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
  line-height: 1.45;
}

.form-error {
  padding: 10px 12px;
  border-radius: var(--crm-radius-md);
  background: var(--crm-danger-dim);
  border: 1px solid rgba(242, 95, 92, .3);
  color: var(--crm-danger);
  font-size: var(--crm-text-sm);
}

.crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 14px;
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-sm);
  font-weight: 500;
  cursor: pointer;
  transition: var(--crm-transition);
  white-space: nowrap;

  &:disabled {
    opacity: .55;
    cursor: not-allowed;
  }

  &--accent {
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);

    &:hover:not(:disabled) {
      background: rgba(0, 195, 245, .25);
    }
  }

  &--ghost {
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    color: var(--crm-text-secondary);

    &:hover:not(:disabled) {
      background: var(--crm-bg-overlay);
      color: var(--crm-text-primary);
    }
  }
}
</style>
