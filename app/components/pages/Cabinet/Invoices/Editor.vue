<!-- app/components/pages/Cabinet/Invoices/Editor.vue -->
<template>
  <div class="inv-editor">
    <PageTitle :title="pageTitle" icon="mdi:receipt-text-outline" :badge="statusLabel">
      <template #actions>
        <NuxtLink :to="backLink" class="crm-btn crm-btn--ghost crm-btn--sm">
          <Icon name="mdi:arrow-left" size="14" /> {{ backLabel }}
        </NuxtLink>
        <button v-if="invoiceId" type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="openPrint">
          <Icon name="mdi:printer-outline" size="14" /> Печать / PDF
        </button>
        <button type="button" class="crm-btn crm-btn--accent crm-btn--sm" :disabled="saving" @click="save">
          <Icon name="mdi:content-save-outline" size="14" />
          {{ saving ? 'Сохранение…' : (invoiceId ? 'Сохранить' : 'Создать счёт') }}
        </button>
      </template>
    </PageTitle>

    <div v-if="loading" class="inv-editor__state">Загрузка счёта…</div>

    <div v-else class="inv-editor__body">
      <!-- Статус и действия -->
      <div v-if="invoiceId" class="status-bar">
        <span :class="['inv-status', `inv-status--${form.status}`]">{{ statusLabel }}</span>
        <div class="status-bar__actions">
          <button v-if="form.status === 'draft'" type="button" class="crm-btn crm-btn--accent crm-btn--sm" @click="changeStatus('issued')">
            Выставить
          </button>
          <button v-if="form.status === 'issued'" type="button" class="crm-btn crm-btn--accent crm-btn--sm" @click="changeStatus('sent')">
            Отметить отправленным
          </button>
          <button v-if="form.status === 'issued' || form.status === 'sent'" type="button" class="crm-btn crm-btn--accent crm-btn--sm" @click="changeStatus('paid')">
            Оплачен
          </button>
          <button v-if="form.status !== 'cancelled'" type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="changeStatus('cancelled')">
            Отменить
          </button>
          <button v-if="form.status === 'cancelled'" type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="changeStatus('draft')">
            Вернуть в черновик
          </button>
        </div>
      </div>

      <!-- Контекст объекта: счёт привязан к объекту -->
      <div v-if="form.objectId" class="object-banner">
        <Icon name="mdi:office-building-outline" size="18" class="object-banner__icon" />
        <div class="object-banner__body">
          <div class="object-banner__title">{{ linkedObjectName }}</div>
          <div class="object-banner__hint">
            {{ form.syncWithObject
              ? 'После сохранения счёт появится в разделе «Документы» объекта.'
              : 'Синхронизация с объектом выключена — в документах объекта счёт не появится.' }}
          </div>
        </div>
        <NuxtLink :to="objectLink" class="crm-btn crm-btn--ghost crm-btn--sm">
          <Icon name="mdi:arrow-top-right" size="14" /> Открыть объект
        </NuxtLink>
      </div>

      <!-- 1. Реквизиты счёта -->
      <section class="card">
        <h2 class="card__title">Счёт</h2>
        <div class="grid">
          <label class="field">
            <span class="field__label">Номер счёта</span>
            <input v-model="form.number" class="input" type="text" placeholder="161226/1" @input="onNumberInput" />
          </label>
          <label class="field">
            <span class="field__label">Дата счёта</span>
            <input v-model="form.invoiceDate" class="input" type="date" />
          </label>
          <label class="field">
            <span class="field__label">От кого (поставщик)</span>
            <select v-model="form.sellerKey" class="input" @change="onSellerChange">
              <option v-for="s in SELLERS" :key="s.key" :value="s.key">{{ s.shortName }}</option>
            </select>
          </label>
          <label class="field">
            <span class="field__label">Банк получателя</span>
            <select v-model="form.bankKey" class="input" @change="onBankChange">
              <option v-for="b in sellerBanks" :key="b.key" :value="b.key">{{ b.label }}</option>
            </select>
          </label>
          <label class="field">
            <span class="field__label">Расчётный счёт</span>
            <input v-model="form.bankAccount" class="input input--mono" type="text" placeholder="р/с получателя" />
          </label>
        </div>
        <div class="bank-preview">
          <span>Банк: <b>{{ currentBank?.bankName || '—' }}</b></span>
          <span>БИК: <b>{{ currentBank?.bik || '—' }}</b></span>
          <span>К/с: <b>{{ currentBank?.corrAccount || '—' }}</b></span>
          <span v-if="!form.bankAccount" class="bank-preview__warn">⚠️ Не указан расчётный счёт — впишите его вручную</span>
        </div>
        <!-- Корр. счёт в печатной форме нужен редко — по умолчанию строка скрыта.
             В QR-код он попадает всегда (обязателен для СТ QR). -->
        <label class="check">
          <input v-model="form.showCorrAccount" type="checkbox" />
          <span>Показывать кор. счёт в печатной форме</span>
        </label>
      </section>

      <!-- 2. Покупатель -->
      <section class="card">
        <h2 class="card__title">Покупатель</h2>
        <div class="buyer-lookup">
          <input
            v-model="form.buyerInn"
            class="input input--mono buyer-lookup__inn"
            type="text"
            placeholder="ИНН (10/12 цифр) или ОГРН"
            @blur="autoLookupBuyer"
          />
          <button
            type="button"
            class="crm-btn crm-btn--accent crm-btn--sm"
            :disabled="lookupLoading || !form.buyerInn"
            @click="lookupBuyer()"
          >
            <Icon name="mdi:database-search-outline" size="14" />
            {{ lookupLoading ? 'Ищем…' : 'Найти в DaData' }}
          </button>
        </div>
        <p v-if="lookupError" class="msg msg--error">{{ lookupError }}</p>
        <p v-if="form.buyerStatus && form.buyerStatus !== 'ACTIVE'" class="msg msg--warn">
          Статус в ЕГРЮЛ/ЕГРИП: {{ buyerStatusText }}
        </p>

        <div class="grid">
          <label class="field field--wide">
            <span class="field__label">Наименование <span class="field__req">*</span></span>
            <input v-model="form.buyerName" class="input" type="text" placeholder="ООО «Ромашка»" />
          </label>
          <label class="field field--wide">
            <span class="field__label">Полное наименование</span>
            <input v-model="form.buyerFullName" class="input" type="text" />
          </label>
          <label class="field">
            <span class="field__label">КПП</span>
            <input v-model="form.buyerKpp" class="input input--mono" type="text" placeholder="—" />
          </label>
          <label class="field">
            <span class="field__label">ОГРН / ОГРНИП</span>
            <input v-model="form.buyerOgrn" class="input input--mono" type="text" placeholder="—" />
          </label>
          <label class="field field--wide">
            <span class="field__label">Адрес</span>
            <input v-model="form.buyerAddress" class="input" type="text" />
          </label>
        </div>
      </section>

      <!-- 3. Позиции -->
      <section class="card">
        <div class="card__head">
          <h2 class="card__title">Позиции счёта</h2>
          <div class="card__head-actions">
            <button type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="addHeading">
              <Icon name="mdi:format-header-pound" size="14" /> Добавить заголовок
            </button>
            <button type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="addItem">
              <Icon name="mdi:plus" size="14" /> Добавить позицию
            </button>
          </div>
        </div>

        <div class="items">
          <div class="items__head">
            <span>Наименование</span>
            <span>Ед.</span>
            <span>Кол-во</span>
            <span>Цена, ₽</span>
            <span>Сумма, ₽</span>
            <span></span>
          </div>
          <template v-for="(item, index) in form.items" :key="index">
            <!-- Заголовок раздела: только подпись, без количества, цены и суммы -->
            <div v-if="item.isHeading" class="items__row items__row--heading">
              <span class="items__heading-tag">
                <Icon name="mdi:format-header-pound" size="13" /> Заголовок
              </span>
              <input
                v-model="item.name"
                class="input items__heading-input"
                type="text"
                placeholder="Например: Работы"
              />
              <div class="items__actions">
                <button
                  type="button"
                  class="icon-btn"
                  title="Переместить выше"
                  :disabled="index === 0"
                  @click="moveItem(index, -1)"
                >
                  <Icon name="mdi:arrow-up" size="15" />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  title="Переместить ниже"
                  :disabled="index === form.items.length - 1"
                  @click="moveItem(index, 1)"
                >
                  <Icon name="mdi:arrow-down" size="15" />
                </button>
                <button
                  type="button"
                  class="icon-btn icon-btn--danger"
                  title="Удалить заголовок"
                  @click="removeItem(index)"
                >
                  <Icon name="mdi:trash-can-outline" size="15" />
                </button>
              </div>
            </div>
            <div v-else class="items__row">
              <input v-model="item.name" class="input" type="text" placeholder="Например: Отделочные работы" />
              <input v-model="item.unit" class="input" type="text" placeholder="м²" />
              <input v-model="item.quantity" class="input input--num" type="number" step="0.001" min="0" />
              <input v-model="item.unitPrice" class="input input--num" type="number" step="0.01" min="0" />
              <span class="items__amount">{{ formatAmount(itemAmount(index)) }}</span>
              <div class="items__actions">
                <button
                  type="button"
                  class="icon-btn"
                  title="Переместить выше"
                  :disabled="index === 0"
                  @click="moveItem(index, -1)"
                >
                  <Icon name="mdi:arrow-up" size="15" />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  title="Переместить ниже"
                  :disabled="index === form.items.length - 1"
                  @click="moveItem(index, 1)"
                >
                  <Icon name="mdi:arrow-down" size="15" />
                </button>
                <button
                  type="button"
                  class="icon-btn icon-btn--danger"
                  title="Удалить позицию"
                  @click="removeItem(index)"
                >
                  <Icon name="mdi:trash-can-outline" size="15" />
                </button>
              </div>
            </div>
          </template>
        </div>

        <div class="totals">
          <label class="vat-toggle">
            <input v-model="form.vatEnabled" type="checkbox" />
            <span>Начислять НДС</span>
          </label>
          <select v-if="form.vatEnabled" v-model.number="form.vatRate" class="input vat-rate">
            <option :value="20">20%</option>
            <option :value="10">10%</option>
            <option :value="7">7%</option>
            <option :value="5">5%</option>
            <option :value="0">0%</option>
          </select>

          <div class="totals__rows">
            <div class="totals__row">
              <span>Итого:</span>
              <b>{{ formatInvoiceMoney(subtotal) }}</b>
            </div>
            <div class="totals__row">
              <span>НДС{{ form.vatEnabled ? ` ${form.vatRate}%` : '' }}:</span>
              <b>{{ form.vatEnabled ? formatInvoiceMoney(vatAmount) : 'Без НДС' }}</b>
            </div>
            <div class="totals__row totals__row--grand">
              <span>Всего к оплате:</span>
              <b>{{ formatInvoiceMoney(total) }}</b>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. Назначение платежа -->
      <section class="card">
        <h2 class="card__title">Назначение платежа</h2>
        <div class="grid">
          <label class="field">
            <span class="field__label">Вид платежа</span>
            <select v-model="form.purposeKind" class="input">
              <option value="advance">Авансовый</option>
              <option value="intermediate">Промежуточный</option>
              <option value="final">Закрывающий</option>
              <option value="other">Другое</option>
            </select>
          </label>
          <label class="field">
            <span class="field__label">Договор №</span>
            <input v-model="form.contractNumber" class="input" type="text" placeholder="161226-1" />
          </label>
          <label class="field">
            <span class="field__label">Дата договора</span>
            <input v-model="form.contractDate" class="input" type="date" />
          </label>
        </div>
        <label class="field">
          <span class="field__label field__label--row">
            Текст назначения платежа
            <button type="button" class="link-btn" @click="applyPurposeTemplate">заполнить по шаблону</button>
          </span>
          <textarea
            v-model="form.paymentPurpose"
            class="input input--textarea"
            rows="3"
            placeholder="Авансовый платёж за отделочные работы по договору № … от …"
            @input="onPurposeInput"
          />
        </label>
      </section>

      <!-- 5. Объект и синхронизация -->
      <section class="card">
        <h2 class="card__title">Объект и синхронизация</h2>
        <div class="grid">
          <label class="field">
            <span class="field__label">Объект</span>
            <select v-model="form.objectId" class="input" @change="onObjectChange">
              <option :value="null">— Без объекта —</option>
              <option v-for="obj in objects" :key="obj.id" :value="obj.id">{{ obj.name }}</option>
            </select>
          </label>
        </div>
        <label class="check">
          <input v-model="form.syncWithObject" type="checkbox" :disabled="!form.objectId" />
          <span>Синхронизировать с объектом (запись в разделе «Счета» объекта)</span>
        </label>
      </section>

      <!-- 6. Комментарий -->
      <section class="card">
        <h2 class="card__title">Комментарий</h2>
        <textarea
          v-model="form.comment"
          class="input input--textarea"
          rows="2"
          placeholder="Внутренний комментарий к счёту"
        />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter, onBeforeRouteLeave } from 'vue-router'
import PageTitle from '~/components/pages/Cabinet/ui/layout/PageTitle.vue'
import type {
  DadataBuyerRequisites,
  InvoiceDTO,
  InvoiceInput,
  InvoiceObjectPrefill,
  InvoicePurposeKind,
  InvoiceStatus,
} from 'shared/types/invoices'
import {
  SELLERS,
  DEFAULT_BANK_KEY,
  DEFAULT_SELLER_KEY,
  getSellerBank,
  getSellerProfile,
} from 'shared/constants/sellers'
import {
  BUYER_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  buildPaymentPurposeTemplate,
  formatAmount,
  formatInvoiceMoney,
  todayIsoDate,
} from 'shared/utils/invoiceFormat'
import { useApi } from '~/composables/useApi'
import { useNotifications } from '~/composables/useNotifications'

const props = withDefaults(defineProps<{
  invoiceId?: number | null
  /** ID объекта, по которому открыт новый счёт (предзаполнение из объекта) */
  initialObjectId?: number | null
  /** Куда вернуться (например, карточка объекта) — только внутренние пути кабинета */
  returnTo?: string | null
}>(), {
  invoiceId: null,
  initialObjectId: null,
  returnTo: null,
})

const router = useRouter()
const api = useApi()
const notifications = useNotifications()

interface EditorItem {
  name: string
  unit: string
  quantity: number | string
  unitPrice: number | string
  /** Заголовок раздела: строка-подпись без количества и цены */
  isHeading: boolean
}

/** Пустая позиция (не заголовок) */
function createEmptyItem(): EditorItem {
  return { name: '', unit: '', quantity: 1, unitPrice: '', isHeading: false }
}

/** Пустой заголовок раздела */
function createEmptyHeading(): EditorItem {
  return { name: '', unit: '', quantity: 0, unitPrice: '', isHeading: true }
}

interface EditorForm {
  number: string
  invoiceDate: string
  sellerKey: string
  bankKey: string
  bankAccount: string
  /** Показывать корр. счёт в печатной форме (нужен редко) */
  showCorrAccount: boolean
  status: InvoiceStatus
  buyerName: string
  buyerFullName: string
  buyerInn: string
  buyerKpp: string
  buyerOgrn: string
  buyerType: string
  buyerAddress: string
  buyerStatus: string
  vatEnabled: boolean
  vatRate: number
  purposeKind: InvoicePurposeKind
  paymentPurpose: string
  contractNumber: string
  contractDate: string
  comment: string
  objectId: number | null
  syncWithObject: boolean
  items: EditorItem[]
}

function createEmptyForm(): EditorForm {
  const seller = getSellerProfile(DEFAULT_SELLER_KEY) ?? SELLERS[0]!
  const bank = getSellerBank(seller.key, DEFAULT_BANK_KEY) ?? seller.banks[0]!
  return {
    number: '',
    invoiceDate: todayIsoDate(),
    sellerKey: seller.key,
    bankKey: bank?.key || DEFAULT_BANK_KEY,
    bankAccount: bank?.account || '',
    showCorrAccount: false,
    status: 'draft',
    buyerName: '',
    buyerFullName: '',
    buyerInn: '',
    buyerKpp: '',
    buyerOgrn: '',
    buyerType: '',
    buyerAddress: '',
    buyerStatus: '',
    vatEnabled: false,
    vatRate: 20,
    purposeKind: 'advance',
    paymentPurpose: '',
    contractNumber: '',
    contractDate: '',
    comment: '',
    objectId: null,
    syncWithObject: false,
    items: [createEmptyItem()],
  }
}

const form = ref<EditorForm>(createEmptyForm())
const loading = ref(false)
const saving = ref(false)
const lookupLoading = ref(false)
const lookupError = ref('')
const objects = ref<Array<{ id: number; name: string }>>([])
const purposeTouched = ref(false)
let numberWasAuto = true

// Объект из предзаполнения (название нужно для плашки до загрузки списка объектов)
const objectContext = ref<{ id: number; name: string; address: string | null } | null>(null)

// Снимок последнего сохранённого состояния формы (для предупреждения о несохранённых изменениях)
const savedSnapshot = ref('')

const pageTitle = computed(() => (props.invoiceId ? `Счёт № ${form.value.number || '—'}` : 'Новый счёт'))
const statusLabel = computed(() => INVOICE_STATUS_LABELS[form.value.status] || form.value.status)
const sellerBanks = computed(() => getSellerProfile(form.value.sellerKey)?.banks ?? [])
const currentBank = computed(() => getSellerBank(form.value.sellerKey, form.value.bankKey))
const buyerStatusText = computed(() => BUYER_STATUS_LABELS[form.value.buyerStatus] || form.value.buyerStatus)

/** Куда вернуться после сохранения: только внутренние пути кабинета */
const safeReturnTo = computed(() => {
  const value = String(props.returnTo || '')
  if (!value.startsWith('/cabinet/') || value.startsWith('//')) return ''
  return value
})
const backLink = computed(() => safeReturnTo.value || '/cabinet/invoices')
const backLabel = computed(() => (safeReturnTo.value ? 'К объекту' : 'К списку'))

/** Объект, к которому привязан счёт (название для плашки) */
const linkedObjectName = computed(() => {
  const id = form.value.objectId
  if (!id) return ''
  if (objectContext.value && objectContext.value.id === id) return objectContext.value.name
  return objects.value.find(obj => obj.id === id)?.name || `Объект #${id}`
})
const objectLink = computed(() => (
  form.value.objectId ? `/cabinet/objects/${form.value.objectId}?tab=documents` : '/cabinet/objects'
))

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function itemAmount(index: number): number {
  const item = form.value.items[index]
  if (!item) return 0
  // Заголовок раздела в суммах не участвует
  if (item.isHeading) return 0
  const qty = Number(String(item.quantity).replace(',', '.')) || 0
  const price = Number(String(item.unitPrice).replace(',', '.')) || 0
  return round(qty * price)
}

const subtotal = computed(() => round(
  form.value.items.reduce((sum, _item, index) => sum + itemAmount(index), 0)
))
const vatAmount = computed(() => (
  form.value.vatEnabled
    ? round(subtotal.value * ((Number(form.value.vatRate) || 0) / 100))
    : 0
))
const total = computed(() => round(subtotal.value + vatAmount.value))

function onSellerChange() {
  const seller = getSellerProfile(form.value.sellerKey)
  if (!seller) return
  const bank = seller.banks.find(b => b.key === form.value.bankKey) ?? seller.banks[0]
  if (bank) {
    form.value.bankKey = bank.key
    form.value.bankAccount = bank.account
  }
}

function onBankChange() {
  const bank = getSellerBank(form.value.sellerKey, form.value.bankKey)
  form.value.bankAccount = bank?.account || ''
}

function addItem() {
  form.value.items.push(createEmptyItem())
}

function addHeading() {
  form.value.items.push(createEmptyHeading())
}

/**
 * Удаление строки (позиции или заголовка).
 * Если строк больше нет — оставляем одну пустую позицию, чтобы форма не «схлопнулась».
 */
function removeItem(index: number) {
  form.value.items.splice(index, 1)
  if (!form.value.items.length) {
    form.value.items.push(createEmptyItem())
  }
}

/** Перемещение строки на одну позицию вверх (-1) или вниз (1) */
function moveItem(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= form.value.items.length) return
  const items = form.value.items
  const [row] = items.splice(index, 1)
  if (row) items.splice(target, 0, row)
}

function refreshPurposeTemplate() {
  form.value.paymentPurpose = buildPaymentPurposeTemplate({
    purposeKind: form.value.purposeKind,
    number: form.value.number,
    invoiceDate: form.value.invoiceDate,
    contractNumber: form.value.contractNumber,
    contractDate: form.value.contractDate,
  })
}

watch(
  () => [
    form.value.purposeKind,
    form.value.contractNumber,
    form.value.contractDate,
    form.value.number,
    form.value.invoiceDate,
  ],
  () => {
    if (!purposeTouched.value) refreshPurposeTemplate()
  }
)

function onPurposeInput() {
  purposeTouched.value = true
}

function applyPurposeTemplate() {
  purposeTouched.value = false
  refreshPurposeTemplate()
}

function onNumberInput() {
  numberWasAuto = false
}

async function loadNextNumber() {
  try {
    const res = await api.get<{ number: string }>('/api/invoices/next-number', {
      query: { date: form.value.invoiceDate },
    })
    form.value.number = res.number
    numberWasAuto = true
    if (!purposeTouched.value) refreshPurposeTemplate()
  } catch {
    // Если не удалось получить номер — сервер сгенерирует его при сохранении
  }
}

watch(
  () => form.value.invoiceDate,
  (newDate, oldDate) => {
    if (props.invoiceId || !numberWasAuto || !oldDate || newDate === oldDate) return
    loadNextNumber()
  }
)

/**
 * Подбор реквизитов покупателя в DaData по ИНН/ОГРН.
 * silent — без тоста об успехе (автоподстановка при открытии счёта по объекту).
 */
async function lookupBuyer(options: { silent?: boolean } = {}) {
  const query = String(form.value.buyerInn || '').trim()
  if (!query) return false

  lookupLoading.value = true
  lookupError.value = ''
  try {
    const res = await api.post<{ buyer: DadataBuyerRequisites }>('/api/dadata/party', { query })
    const buyer = res.buyer
    form.value.buyerName = buyer.name
    form.value.buyerFullName = buyer.fullName
    form.value.buyerInn = buyer.inn || query
    form.value.buyerKpp = buyer.kpp || ''
    form.value.buyerOgrn = buyer.ogrn || ''
    form.value.buyerType = buyer.type || ''
    form.value.buyerAddress = buyer.address || ''
    form.value.buyerStatus = buyer.status || ''
    if (!options.silent) notifications.success('Реквизиты покупателя заполнены из DaData')
    return true
  } catch (e: any) {
    lookupError.value = e?.data?.message || e?.message || 'Не удалось получить реквизиты в DaData'
    return false
  } finally {
    lookupLoading.value = false
  }
}

function autoLookupBuyer() {
  const inn = String(form.value.buyerInn || '').trim()
  if (/^\d{10}$|^\d{12}$|^\d{13}$|^\d{15}$/.test(inn) && !form.value.buyerName) {
    lookupBuyer()
  }
}

async function loadObjects() {
  try {
    const list = await api.get<Array<{ id: number; name: string }>>('/api/objects')
    objects.value = (list || []).map(obj => ({ id: Number(obj.id), name: obj.name }))
  } catch {
    // Не критично
  }
}

/**
 * Подставить данные объекта в счёт:
 * - объект + синхронизация (строка появится в «Документах» объекта);
 * - ИНН организации → реквизиты покупателя из DaData (автоматически);
 * - номер/дата договора объекта → «Договор № / Дата договора»;
 * - объект в комментарии, чтобы счёт был узнаваем в списке.
 * Заполняются только пустые поля — введённое пользователем не затираем.
 */
async function applyObjectPrefill(objectId: number) {
  try {
    const prefill = await api.get<InvoiceObjectPrefill>('/api/invoices/prefill', {
      query: { objectId: String(objectId) },
    })
    const object = prefill.object
    objectContext.value = { id: object.id, name: object.name, address: object.address }

    form.value.objectId = object.id
    form.value.syncWithObject = true

    // Если список объектов ещё не загрузился — добавим объект, чтобы select его показал
    if (!objects.value.some(obj => obj.id === object.id)) {
      objects.value = [...objects.value, { id: object.id, name: object.name }]
    }

    // Покупатель: из организации берём только ИНН, остальные реквизиты — из DaData
    const groupInn = String(prefill.buyer?.inn || '').trim()
    if (groupInn && !form.value.buyerInn) {
      form.value.buyerInn = groupInn
      await lookupBuyer({ silent: true })
    }

    // Договор объекта → поля счёта
    if (prefill.contract?.number && !form.value.contractNumber) {
      form.value.contractNumber = prefill.contract.number
    }
    if (prefill.contract?.date && !form.value.contractDate) {
      form.value.contractDate = prefill.contract.date
    }

    // Объект в комментарии (если комментарий ещё пуст)
    if (!form.value.comment) {
      form.value.comment = object.address
        ? `Объект: ${object.name} (${object.address})`
        : `Объект: ${object.name}`
    }
  } catch (e: any) {
    notifications.error(e?.data?.message || 'Не удалось подставить данные объекта')
  }
}

async function onObjectChange() {
  form.value.syncWithObject = Boolean(form.value.objectId)
  const objectId = Number(form.value.objectId)
  if (!objectId) return
  // Ручной выбор объекта: если покупатель ещё не заполнен — подставим по организации
  if (!form.value.buyerName && !form.value.buyerInn) {
    await applyObjectPrefill(objectId)
  }
}

function fillForm(inv: InvoiceDTO) {
  form.value = {
    number: inv.number,
    invoiceDate: inv.invoiceDate,
    sellerKey: inv.sellerKey,
    bankKey: inv.bankKey,
    bankAccount: inv.bankAccount,
    showCorrAccount: Boolean(inv.showCorrAccount),
    status: inv.status,
    buyerName: inv.buyerName,
    buyerFullName: inv.buyerFullName || '',
    buyerInn: inv.buyerInn || '',
    buyerKpp: inv.buyerKpp || '',
    buyerOgrn: inv.buyerOgrn || '',
    buyerType: inv.buyerType || '',
    buyerAddress: inv.buyerAddress || '',
    buyerStatus: inv.buyerStatus || '',
    vatEnabled: inv.vatEnabled,
    vatRate: inv.vatRate,
    purposeKind: inv.purposeKind,
    paymentPurpose: inv.paymentPurpose || '',
    contractNumber: inv.contractNumber || '',
    contractDate: inv.contractDate || '',
    comment: inv.comment || '',
    objectId: inv.objectId,
    syncWithObject: inv.syncWithObject,
    items: inv.items.length
      ? inv.items.map(item => ({
          name: item.name,
          unit: item.unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          isHeading: Boolean(item.isHeading),
        }))
      : [createEmptyItem()],
  }
  purposeTouched.value = Boolean(inv.paymentPurpose)
  numberWasAuto = false
}

function buildPayload(): InvoiceInput {
  return {
    number: form.value.number,
    invoiceDate: form.value.invoiceDate,
    sellerKey: form.value.sellerKey,
    bankKey: form.value.bankKey,
    bankAccount: form.value.bankAccount,
    showCorrAccount: form.value.showCorrAccount,
    status: form.value.status,
    buyerName: form.value.buyerName,
    buyerFullName: form.value.buyerFullName,
    buyerInn: form.value.buyerInn,
    buyerKpp: form.value.buyerKpp,
    buyerOgrn: form.value.buyerOgrn,
    buyerType: form.value.buyerType,
    buyerAddress: form.value.buyerAddress,
    buyerStatus: form.value.buyerStatus,
    vatEnabled: form.value.vatEnabled,
    vatRate: form.value.vatRate,
    purposeKind: form.value.purposeKind,
    paymentPurpose: form.value.paymentPurpose,
    contractNumber: form.value.contractNumber,
    contractDate: form.value.contractDate,
    comment: form.value.comment,
    objectId: form.value.objectId,
    syncWithObject: form.value.syncWithObject,
    items: form.value.items.map(item => ({
      name: item.name,
      unit: item.unit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      isHeading: item.isHeading,
    })),
  }
}

/**
 * Текущее состояние формы в виде строки — для сравнения с сохранённым.
 * Количество/цену приводим к строке, чтобы «1» из input и 1 из сервера не считались разными.
 */
function currentSnapshot(): string {
  const payload = buildPayload()
  return JSON.stringify({
    ...payload,
    items: (payload.items || []).map(item => (
      item.isHeading
        // У заголовка значимо только название: единицу, количество и цену сервер обнуляет
        ? { isHeading: true, name: item.name ?? '' }
        : {
            isHeading: false,
            name: item.name ?? '',
            unit: item.unit ?? '',
            quantity: String(item.quantity ?? ''),
            unitPrice: String(item.unitPrice ?? ''),
          }
    )),
  })
}

/** Зафиксировать текущее состояние формы как «сохранённое» */
function markSaved() {
  savedSnapshot.value = currentSnapshot()
}

const isDirty = computed(() =>
  savedSnapshot.value !== '' && currentSnapshot() !== savedSnapshot.value
)

/** Закрытие/перезагрузка вкладки при несохранённых изменениях */
function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!isDirty.value) return
  event.preventDefault()
  event.returnValue = ''
}

// Уход со страницы (клик по ссылке/меню, кнопка «Назад» в браузере)
onBeforeRouteLeave(() => {
  if (!isDirty.value) return true
  return confirm('В счёте есть несохранённые изменения. Выйти без сохранения?')
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

async function save() {
  if (!form.value.buyerName.trim()) {
    notifications.warning('Укажите наименование покупателя')
    return
  }

  saving.value = true
  try {
    const payload = buildPayload()
    const res = props.invoiceId
      ? await api.put<{ invoice: InvoiceDTO }>(`/api/invoices/${props.invoiceId}`, payload)
      : await api.post<{ invoice: InvoiceDTO }>('/api/invoices', payload)

    fillForm(res.invoice)
    markSaved()
    notifications.success('Счёт сохранён')

    if (!props.invoiceId) {
      const path = `/cabinet/invoices/${res.invoice.id}`
      await router.replace(
        safeReturnTo.value
          ? { path, query: { returnTo: safeReturnTo.value } }
          : { path }
      )
    }
  } catch (e: any) {
    notifications.error(e?.data?.message || e?.message || 'Не удалось сохранить счёт')
  } finally {
    saving.value = false
  }
}

async function changeStatus(status: InvoiceStatus) {
  if (!props.invoiceId) return
  try {
    const res = await api.post<{ invoice: InvoiceDTO }>(
      `/api/invoices/${props.invoiceId}/status`,
      { status }
    )
    fillForm(res.invoice)
    markSaved()
    notifications.success(`Статус счёта: ${INVOICE_STATUS_LABELS[status]}`)
  } catch (e: any) {
    notifications.error(e?.data?.message || 'Не удалось изменить статус счёта')
  }
}

function openPrint() {
  if (!props.invoiceId) {
    notifications.warning('Сначала сохраните счёт')
    return
  }
  window.open(`/cabinet/invoices/print/${props.invoiceId}`, '_blank', 'noopener')
}

onMounted(async () => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  loadObjects()

  if (props.invoiceId) {
    loading.value = true
    try {
      const res = await api.get<{ invoice: InvoiceDTO }>(`/api/invoices/${props.invoiceId}`)
      fillForm(res.invoice)
    } catch (e: any) {
      notifications.error(e?.data?.message || 'Не удалось загрузить счёт')
    } finally {
      loading.value = false
    }
  } else {
    await loadNextNumber()
    refreshPurposeTemplate()

    // Открыт по объекту (кнопка «Выставить счёт» в документах объекта)
    const initialObjectId = Number(props.initialObjectId)
    if (Number.isInteger(initialObjectId) && initialObjectId > 0) {
      await applyObjectPrefill(initialObjectId)
    }
  }

  // Исходное состояние формы считаем «сохранённым».
  // nextTick — чтобы watcher шаблона назначения платежа успел дописать поле
  // (иначе форма сразу после открытия считалась бы «изменённой»).
  await nextTick()
  markSaved()
})
</script>

<style lang="scss" scoped>
.inv-editor {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__state {
    padding: 40px 24px;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }

  &__body {
    padding: 16px 24px 40px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
}

.status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &__actions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
}

// Плашка контекста объекта: к какому объекту привязан счёт
.object-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  background: var(--crm-accent-dim);
  border: 1px solid var(--crm-accent-border);
  border-radius: var(--crm-radius-lg);

  &__icon {
    color: var(--crm-accent);
    flex-shrink: 0;
  }

  &__body {
    flex: 1;
    min-width: 180px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__title {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__hint {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-secondary);
  }
}

.card {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  padding: 14px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  &__head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__title {
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;

  &--wide {
    grid-column: 1 / -1;
  }

  &__label {
    font-size: var(--crm-text-sm);
    font-weight: 500;
    color: var(--crm-text-secondary);

    &--row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
  }

  &__req {
    color: var(--crm-danger);
  }
}

.input {
  width: 100%;
  box-sizing: border-box;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border-hover);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-primary);
  font-size: var(--crm-text-sm);
  font-family: var(--crm-font-sans);
  padding: 8px 12px;
  outline: none;
  transition: var(--crm-transition);
  color-scheme: dark;

  &::placeholder {
    color: var(--crm-text-disabled);
  }

  &:focus {
    border-color: var(--crm-accent);
    box-shadow: 0 0 0 3px var(--crm-accent-dim);
  }

  &--mono {
    font-family: 'JetBrains Mono', 'Courier New', monospace;
  }

  &--num {
    text-align: right;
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

.link-btn {
  background: transparent;
  border: none;
  padding: 0;
  color: var(--crm-accent);
  font-size: var(--crm-text-xs);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;

  &:hover {
    color: var(--crm-text-primary);
  }
}

.check {
  display: inline-flex;
  align-items: flex-start;
  gap: 8px;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);

  input {
    margin-top: 2px;
    accent-color: var(--crm-accent);
  }
}

.bank-preview {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  padding: 8px 10px;
  background: var(--crm-bg-elevated);
  border: 1px dashed var(--crm-border-hover);
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-xs);
  color: var(--crm-text-secondary);

  b {
    color: var(--crm-text-primary);
  }

  &__warn {
    color: var(--crm-warning);
  }
}

.buyer-lookup {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;

  &__inn {
    flex: 0 1 260px;
    min-width: 200px;
  }
}

.msg {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-xs);

  &--error {
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
  }

  &--warn {
    background: var(--crm-warning-dim);
    color: var(--crm-warning);
  }
}

.items {
  display: flex;
  flex-direction: column;
  gap: 6px;

  &__head,
  &__row {
    display: grid;
    grid-template-columns: minmax(180px, 1fr) 70px 100px 120px 120px 96px;
    gap: 6px;
    align-items: center;
  }

  &__head {
    padding: 0 2px 2px;
    font-size: var(--crm-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--crm-text-muted);
  }

  &__amount {
    text-align: right;
    font-weight: 600;
    color: var(--crm-text-primary);
    white-space: nowrap;
    font-size: var(--crm-text-sm);
  }

  // Кнопки строки: переместить выше/ниже, удалить
  &__actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
  }

  // Заголовок раздела: плашка + название на всю ширину + кнопки
  &__row--heading {
    grid-template-columns: auto minmax(180px, 1fr) 96px;
    padding: 4px;
    background: var(--crm-bg-elevated);
    border: 1px dashed var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
  }

  &__heading-tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: var(--crm-radius-sm);
    background: var(--crm-accent-dim);
    color: var(--crm-accent);
    font-size: var(--crm-text-xs);
    font-weight: 600;
    white-space: nowrap;
  }

  &__heading-input {
    font-weight: 600;
  }

  @media (max-width: 780px) {
    &__head {
      display: none;
    }

    &__row {
      grid-template-columns: 1fr 1fr;
      padding: 8px;
      border: 1px solid var(--crm-border);
      border-radius: var(--crm-radius-md);

      & > :first-child {
        grid-column: 1 / -1;
      }
    }

    &__row--heading {
      grid-template-columns: 1fr;

      & > :first-child {
        grid-column: auto;
      }
    }
  }
}

.totals {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--crm-border);

  &__rows {
    margin-left: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 260px;
  }

  &__row {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);

    b {
      color: var(--crm-text-primary);
      white-space: nowrap;
    }

    &--grand {
      padding-top: 6px;
      border-top: 1px solid var(--crm-border-hover);
      font-size: var(--crm-text-md);

      b {
        color: var(--crm-success);
      }
    }
  }
}

.vat-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
  cursor: pointer;

  input {
    accent-color: var(--crm-accent);
  }
}

.vat-rate {
  width: 90px;
}

.inv-status {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--crm-radius-sm);
  font-size: var(--crm-text-xs);
  font-weight: 600;
  white-space: nowrap;

  &--draft {
    background: var(--crm-bg-overlay);
    color: var(--crm-text-secondary);
  }

  &--issued {
    background: var(--crm-warning-dim);
    color: var(--crm-warning);
  }

  &--sent {
    background: var(--crm-accent-dim);
    color: var(--crm-accent);
  }

  &--paid {
    background: var(--crm-success-dim);
    color: var(--crm-success);
  }

  &--cancelled {
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
  }
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-sm);
  color: var(--crm-text-muted);
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    background: var(--crm-bg-overlay);
    border-color: var(--crm-border-hover);
    color: var(--crm-text-primary);
  }

  &:disabled {
    opacity: 0.35;
    cursor: default;
    pointer-events: none;
  }

  &--danger:hover {
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
  }
}
</style>

