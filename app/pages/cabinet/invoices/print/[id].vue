<!-- app/pages/cabinet/invoices/print/[id].vue -->
<!-- Печатная форма счёта на оплату (открывается в новой вкладке, печать через браузер). -->
<template>
  <div class="inv-print">
    <!-- Панель действий: «прилипает» к верху, на печать не идёт -->
    <header class="inv-print__bar no-print">
      <div class="inv-print__bar-inner">
        <div class="inv-print__lead">
          <NuxtLink
            to="/cabinet/invoices"
            class="inv-print__back"
            title="К списку счетов"
            aria-label="К списку счетов"
          >
            <Icon name="mdi:arrow-left" size="18" />
            <span class="inv-print__back-text">Счета</span>
          </NuxtLink>

          <span class="inv-print__divider" aria-hidden="true" />

          <div class="inv-print__doc">
            <img class="inv-print__logo" src="/favicon.ico" alt="ГлавПрофи" width="26" height="26">
            <span class="inv-print__doc-title">
              {{ invoice ? `Счёт № ${invoice.number}` : 'Счёт на оплату' }}
            </span>
            <template v-if="invoice">
              <span class="inv-print__doc-meta">{{ formatDateRu(invoice.invoiceDate) }}</span>
              <span class="inv-print__status" :class="`inv-print__status--${invoice.status}`">
                {{ INVOICE_STATUS_LABELS[invoice.status] }}
              </span>
            </template>
          </div>
        </div>

        <div class="inv-print__actions">
          <NuxtLink
            v-if="invoice"
            :to="`/cabinet/invoices/${invoice.id}`"
            class="inv-print__btn inv-print__btn--ghost"
            title="Открыть карточку счёта"
            aria-label="Открыть карточку счёта"
          >
            <Icon name="mdi:open-in-new" size="16" />
            <span class="inv-print__btn-text">Открыть счёт</span>
          </NuxtLink>
          <button
            v-if="invoice"
            type="button"
            class="inv-print__btn inv-print__btn--ghost"
            title="Скопировать реквизиты"
            aria-label="Скопировать реквизиты"
            @click="copyRequisites"
          >
            <Icon name="mdi:content-copy" size="16" />
            <span class="inv-print__btn-text">Реквизиты</span>
          </button>
          <!-- «Скачать PDF»: два варианта — чистый бланк и с подписью/печатью -->
          <div v-if="invoice" ref="pdfMenuRef" class="inv-print__pdf" :class="{ 'is-open': pdfMenuOpen }">
            <button
              type="button"
              class="inv-print__btn inv-print__btn--primary"
              aria-haspopup="menu"
              :aria-expanded="pdfMenuOpen"
              :disabled="printing"
              @click="togglePdfMenu"
            >
              <Icon name="mdi:file-download-outline" size="16" />
              <span>Скачать PDF</span>
              <Icon name="mdi:chevron-down" size="16" class="inv-print__pdf-caret" />
            </button>

            <div v-if="pdfMenuOpen" class="inv-print__pdf-menu" role="menu">
              <button
                type="button"
                class="inv-print__pdf-item"
                role="menuitem"
                :disabled="printing"
                @click="downloadPdf(false)"
              >
                <Icon name="mdi:file-pdf-box" size="16" class="inv-print__pdf-item-icon" />
                <span class="inv-print__pdf-item-body">
                  <span class="inv-print__pdf-item-title">Без подписи и печати</span>
                  <span class="inv-print__pdf-item-hint">Чистый бланк счёта</span>
                </span>
              </button>
              <button
                type="button"
                class="inv-print__pdf-item"
                role="menuitem"
                :disabled="printing"
                @click="downloadPdf(true)"
              >
                <Icon name="mdi:file-certificate-outline" size="16" class="inv-print__pdf-item-icon" />
                <span class="inv-print__pdf-item-body">
                  <span class="inv-print__pdf-item-title">С подписью и печатью</span>
                  <span class="inv-print__pdf-item-hint">Подпись руководителя и печать организации</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>

    <!-- Предупреждения о проблемных данных — только на экране, на печать не идут -->
    <div v-if="warnings.length" class="inv-print__warnings no-print" role="status">
      <div class="inv-print__warnings-head">
        <Icon name="mdi:alert-outline" size="16" />
        <span>Проверьте данные перед отправкой</span>
      </div>
      <ul class="inv-print__warnings-list">
        <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
      </ul>
    </div>

    <!-- Загрузка: скелетон листа A4 (как у настоящего документа) -->
    <div v-if="loading" class="inv-print__skeleton no-print" aria-hidden="true">
      <div class="inv-print__sk inv-print__sk--head" />
      <div class="inv-print__sk inv-print__sk--block" />
      <div class="inv-print__sk inv-print__sk--block" />
      <div class="inv-print__sk inv-print__sk--row" />
      <div class="inv-print__sk inv-print__sk--row" />
      <div class="inv-print__sk inv-print__sk--row" />
      <div class="inv-print__sk inv-print__sk--row" />
      <div class="inv-print__sk inv-print__sk--total" />
      <span class="inv-print__sr">Загрузка счёта…</span>
    </div>

    <div v-else-if="error" class="inv-print__error no-print">
      <div class="inv-print__error-card">
        <Icon name="mdi:file-alert-outline" size="34" />
        <div class="inv-print__error-title">Не удалось открыть счёт</div>
        <div class="inv-print__error-text">{{ error }}</div>
        <button type="button" class="inv-print__btn inv-print__btn--primary" @click="load">
          <Icon name="mdi:refresh" size="16" /> Повторить
        </button>
      </div>
    </div>

    <PagesCabinetInvoicesDocument
      v-else-if="invoice"
      :invoice="invoice"
      :signed="signed"
      :signature-src="signatureSrc"
      :stamp-src="stampSrc"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import type { InvoiceDTO } from 'shared/types/invoices'
import {
  BUYER_STATUS_LABELS,
  INVOICE_STATUS_HINTS,
  INVOICE_STATUS_LABELS,
  formatAmount,
  formatDateRu,
} from 'shared/utils/invoiceFormat'
import { useApi } from '~/composables/useApi'
import { useNotifications } from '~/composables/useNotifications'
import { copyToClipboard } from '~/utils/clipboard'

definePageMeta({
  layout: 'empy',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin'],
})

const route = useRoute()
const api = useApi()
const notifications = useNotifications()

const invoice = ref<InvoiceDTO | null>(null)
const loading = ref(true)
const error = ref('')

// ── Меню «Скачать PDF» ─────────────────────────────────────────
const pdfMenuRef = ref<HTMLElement | null>(null)
const pdfMenuOpen = ref(false)
const printing = ref(false)

// ── Вариант «с подписью и печатью» ─────────────────────────────
// Картинки приходят с сервера (data URL из /api/invoices/print-assets):
// в публичном доступе их нет, эндпоинт доступен только администратору.
const signed = ref(false)
const signatureSrc = ref('')
const stampSrc = ref('')
let printAssetsPromise: Promise<void> | null = null

/**
 * Заголовок вкладки = имя PDF: браузер при сохранении страницы в PDF
 * берёт заголовок документа, поэтому после загрузки ставим «Счёт № … от …».
 * У подписанного варианта — своя пометка, чтобы файлы не путались по имени.
 */
const pageTitle = computed(() => {
  if (!invoice.value) return 'Счёт на оплату — печать'
  const base = `Счёт № ${invoice.value.number} от ${formatDateRu(invoice.value.invoiceDate)}`
  return signed.value ? `${base} (с подписью и печатью)` : base
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: pageTitle,
})

/** Предупреждения о проблемных данных (только на экране, в печать не попадают) */
const warnings = computed<string[]>(() => {
  const inv = invoice.value
  if (!inv) return []
  const list: string[] = []

  if (inv.status === 'draft') list.push(INVOICE_STATUS_HINTS.draft)
  if (inv.status === 'cancelled') list.push(INVOICE_STATUS_HINTS.cancelled)

  if (inv.buyerStatus && inv.buyerStatus !== 'ACTIVE') {
    list.push(`Статус контрагента: ${BUYER_STATUS_LABELS[inv.buyerStatus] || inv.buyerStatus}`)
  }
  if (!inv.buyerInn) list.push('Не указан ИНН покупателя — проверьте реквизиты перед отправкой')
  if (!inv.items.length) list.push('В счёте нет позиций')
  if (!inv.bankAccount) {
    list.push('Не указан расчётный счёт получателя — оплата по реквизитам и QR невозможна')
  }

  return list
})

/** Открыть/закрыть меню «Скачать PDF» */
function togglePdfMenu() {
  pdfMenuOpen.value = !pdfMenuOpen.value
}

/** Клик вне меню / Esc — закрываем выпадашку */
function onDocumentPointerDown(event: Event) {
  if (!pdfMenuOpen.value) return
  const root = pdfMenuRef.value
  if (root && event.target instanceof Node && !root.contains(event.target)) {
    pdfMenuOpen.value = false
  }
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') pdfMenuOpen.value = false
}

/** Ленивая загрузка подписи и печати (один запрос на страницу) */
async function loadPrintAssets(): Promise<void> {
  if (signatureSrc.value || stampSrc.value) return
  if (!printAssetsPromise) {
    printAssetsPromise = api
      .get<{ signature: string | null; stamp: string | null }>('/api/invoices/print-assets')
      .then((res) => {
        signatureSrc.value = res.signature || ''
        stampSrc.value = res.stamp || ''
      })
      .catch((e: any) => {
        printAssetsPromise = null
        throw e
      })
  }
  await printAssetsPromise
}

/** Включаем вариант «с подписью и печатью» (картинки + перерисовка листа) */
async function enableSigned(): Promise<void> {
  await loadPrintAssets()
  signed.value = true
  if (!signatureSrc.value && !stampSrc.value) {
    notifications.warning(
      'Не удалось загрузить подпись и печать',
      'Файлы подписи/печати недоступны — счёт будет распечатан без них'
    )
  }
}

/** Ждём декодирования картинок подписи/печати: иначе на печать могут не попасть */
async function waitForSignatureImages(): Promise<void> {
  await nextTick()
  const images = Array.from(
    document.querySelectorAll<HTMLImageElement>('.doc__sign-image, .doc__sign-stamp')
  )
  await Promise.all(
    images.map((img) => (typeof img.decode === 'function' ? img.decode().catch(() => undefined) : Promise.resolve()))
  )
}

/**
 * «Скачать PDF»: готовим лист (вариант с подписью/печатью или чистый бланк)
 * и открываем диалог печати — «Сохранить как PDF» в браузере.
 */
async function downloadPdf(withSignature: boolean) {
  if (!invoice.value || printing.value) return
  pdfMenuOpen.value = false
  printing.value = true
  try {
    if (withSignature) {
      await enableSigned()
    } else {
      signed.value = false
    }
    await waitForSignatureImages()
    window.print()
  } catch (e: any) {
    notifications.error(
      'Не удалось подготовить PDF',
      e?.data?.message || e?.message || 'Попробуйте ещё раз'
    )
  } finally {
    printing.value = false
  }
}

/** Текст реквизитов для вставки в платёжное поручение (как на /requisites-ip) */
async function copyRequisites() {
  const inv = invoice.value
  if (!inv) return

  const lines = [
    `Получатель: ${inv.sellerName || inv.sellerFullName}`,
    `ИНН: ${inv.sellerInn || '—'}`,
  ]
  if (inv.sellerKpp) lines.push(`КПП: ${inv.sellerKpp}`)
  lines.push(
    `Банк: ${inv.bankName || '—'}`,
    `БИК: ${inv.bankBik || '—'}`,
    `Р/с: ${inv.bankAccount || '—'}`,
    `К/с: ${inv.bankCorrAccount || '—'}`,
    `Сумма: ${formatAmount(inv.total)} ₽`,
  )
  if (inv.paymentPurpose) lines.push(`Назначение платежа: ${inv.paymentPurpose}`)

  const ok = await copyToClipboard(lines.join('\n'))
  if (ok) {
    notifications.success('Реквизиты скопированы', 'Готово для вставки в платёжное поручение')
  } else {
    notifications.error('Не удалось скопировать', 'Проверьте разрешения браузера')
  }
}

/** Загрузка счёта (вынесена в функцию — кнопка «Повторить» при ошибке) */
async function load() {
  loading.value = true
  error.value = ''
  try {
    const id = Number(route.params.id)
    if (!Number.isFinite(id) || id <= 0) {
      throw new Error('Неверный ID счёта')
    }
    const res = await api.get<{ invoice: InvoiceDTO }>(`/api/invoices/${id}`)
    invoice.value = res.invoice
  } catch (e: any) {
    invoice.value = null
    error.value = e?.data?.message || e?.message || 'Не удалось загрузить счёт'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  document.addEventListener('mousedown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeydown)

  await load()

  // Прямая ссылка на подписанный вариант: /cabinet/invoices/print/123?signed=1
  const signedQuery = String(route.query.signed || '').toLowerCase()
  if (invoice.value && (signedQuery === '1' || signedQuery === 'true')) {
    try {
      await enableSigned()
    } catch {
      // Счёт всё равно открыт — подпись можно включить из меню «Скачать PDF»
    }
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>

<style lang="scss">
// Страница печати счёта: светлая подложка, липкая панель действий,
// сам документ — в Document.vue. CRM-токены тут недоступны (layout empy
// не подключает crm-theme.scss), поэтому цвета — палитрой бренда.
.inv-print {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 0 16px 40px;
  background: linear-gradient(180deg, #eef2f7 0%, #e2e8f0 100%);

  &__bar {
    position: sticky;
    top: 0;
    z-index: 20;
    margin: 0 -16px;
    background: rgba(255, 255, 255, 0.88);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    border-bottom: 1px solid rgba(15, 23, 42, 0.08);
  }

  &__bar-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    max-width: 210mm;
    margin: 0 auto;
    padding: 10px 0;
  }

  &__lead {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  &__back {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px 6px 7px;
    border-radius: 8px;
    color: #33404f;
    font-size: 13px;
    font-weight: 600;
    text-decoration: none;
    transition: background-color 0.15s ease, color 0.15s ease;

    &:hover {
      background: rgba(15, 23, 42, 0.06);
      color: #0f172a;
    }
  }

  &__divider {
    width: 1px;
    height: 24px;
    background: rgba(15, 23, 42, 0.1);
  }

  &__doc {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }

  &__logo {
    flex: 0 0 auto;
    display: block;
    width: 26px;
    height: 26px;
    border-radius: 6px;
  }

  &__doc-title {
    color: #0f172a;
    font-size: 14px;
    font-weight: 700;
    white-space: nowrap;
  }

  &__doc-meta {
    color: #5a6678;
    font-size: 13px;
    white-space: nowrap;
  }

  &__actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-left: auto;
  }

  // Чип статуса счёта — только на экране, в печать не идёт
  &__status {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px;
    border-radius: 999px;
    background: #eef2f7;
    color: #5a6678;
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1.55;
    white-space: nowrap;

    &--issued {
      background: #e6f7fd;
      color: #0b6f92;
    }

    &--sent {
      background: #e8f1fe;
      color: #2a5db0;
    }

    &--paid {
      background: #e6f7ee;
      color: #1b7a45;
    }

    &--cancelled {
      background: #fdecec;
      color: #b3261e;
    }
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 8px 14px;
    border: 1px solid transparent;
    border-radius: 8px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;

    &:active {
      transform: translateY(1px);
    }

    &--ghost {
      background: #ffffff;
      border-color: #cbd5e1;
      color: #0f172a;

      &:hover {
        background: #f1f5f9;
        border-color: #b6c2d2;
      }
    }

    &--primary {
      background: #0f172a;
      border-color: #0f172a;
      color: #ffffff;

      &:hover {
        background: #1c2c45;
        border-color: #1c2c45;
      }
    }

    &:disabled {
      opacity: 0.6;
      cursor: default;
    }
  }

  // «Скачать PDF»: кнопка + выпадающее меню с вариантами (без подписи / с подписью и печатью)
  &__pdf {
    position: relative;

    &.is-open &-caret {
      transform: rotate(180deg);
    }

    &-caret {
      transition: transform 0.15s ease;
    }

    &-menu {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 30;
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 252px;
      padding: 6px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
    }

    &-item {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      width: 100%;
      padding: 9px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #0f172a;
      font-family: inherit;
      text-align: left;
      cursor: pointer;
      transition: background-color 0.15s ease;

      &:hover {
        background: #f1f5f9;
      }

      &:active {
        background: #e2e8f0;
      }

      &:disabled {
        opacity: 0.6;
        cursor: default;
      }

      &-icon {
        flex: 0 0 auto;
        margin-top: 1px;
        color: #0b6f92;
      }

      &-body {
        min-width: 0;
      }

      &-title {
        display: block;
        font-size: 13px;
        font-weight: 600;
        line-height: 1.35;
        white-space: nowrap;
      }

      &-hint {
        display: block;
        margin-top: 1px;
        color: #5a6678;
        font-size: 11.5px;
        line-height: 1.35;
      }
    }
  }

  // Предупреждения о проблемных данных: одна карточка со списком
  &__warnings {
    max-width: 210mm;
    margin: 14px auto 0;
    padding: 10px 14px;
    border: 1px solid #f2d49b;
    border-radius: 10px;
    background: #fff8ec;
    color: #7a4a00;
  }

  &__warnings-head {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 5px;
    font-size: 13px;
    font-weight: 700;
  }

  &__warnings-list {
    margin: 0;
    padding-left: 20px;
    font-size: 12.5px;
    line-height: 1.5;

    li + li {
      margin-top: 2px;
    }
  }

  // Скелетон листа A4 на время загрузки
  &__skeleton {
    width: 210mm;
    max-width: 100%;
    min-height: 297mm;
    box-sizing: border-box;
    margin: 16px auto 0;
    padding: 14mm 12mm 12mm;
    border-radius: 6px;
    background: #ffffff;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 14px 36px rgba(15, 23, 42, 0.16);
    overflow: hidden;
  }

  &__sk {
    border-radius: 6px;
    background: linear-gradient(90deg, #eef2f7 25%, #f6f9fc 37%, #eef2f7 63%);
    background-size: 400% 100%;
    animation: inv-print-shimmer 1.4s ease infinite;

    &--head {
      width: 42%;
      height: 26px;
      margin-bottom: 24px;
    }

    &--block {
      height: 74px;
      margin-bottom: 10px;
    }

    &--row {
      height: 22px;
      margin-top: 8px;
    }

    &--total {
      width: 45%;
      height: 44px;
      margin: 26px 0 0 auto;
    }
  }

  &__error {
    display: flex;
    justify-content: center;
    padding: 48px 16px;
  }

  &__error-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    max-width: 380px;
    padding: 28px 28px 24px;
    border: 1px solid rgba(15, 23, 42, 0.08);
    border-radius: 14px;
    background: #ffffff;
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12);
    color: #b3261e;
    text-align: center;

    .inv-print__btn {
      margin-top: 8px;
    }
  }

  &__error-title {
    color: #0f172a;
    font-size: 15px;
    font-weight: 700;
  }

  &__error-text {
    color: #5a6678;
    font-size: 13px;
    line-height: 1.45;
  }

  // Текст для скринридеров: не виден, но озвучивается
  &__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }
}

@keyframes inv-print-shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}

// Узкие экраны: вторичные кнопки — только иконки, панель компактнее
@media screen and (max-width: 640px) {
  .inv-print {
    padding: 0 10px 24px;

    &__bar {
      margin: 0 -10px;
    }

    &__bar-inner {
      gap: 8px;
      padding: 8px 10px;
    }

    &__divider,
    &__back-text,
    &__btn-text {
      display: none;
    }

    &__doc-title {
      font-size: 13px;
    }

    &__doc-meta {
      font-size: 12px;
    }

    &__btn {
      padding: 8px 10px;
    }
  }
}

@media print {
  // Поля страницы задаёт сам лист счёта (.doc__sheet, 14/12/12 мм — как в превью),
  // поэтому поля @page обнуляем: иначе они складываются с полями листа,
  // контент вылезает за A4 и правая часть документа обрезается.
  @page {
    size: A4;
    margin: 0;
  }

  html,
  body {
    margin: 0;
    padding: 0;
    background: #ffffff !important;
  }

  // Скрываем кнопки/панели и прочий «хром» (layout empy — без шапки и подвала)
  .header-container,
  .scroll-top,
  .mobile-bottom-nav,
  .no-print {
    display: none !important;
  }

  .inv-print {
    background: #ffffff;
    padding: 0;
    min-height: auto;
  }
}
</style>
