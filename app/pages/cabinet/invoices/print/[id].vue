<!-- app/pages/cabinet/invoices/print/[id].vue -->
<!-- Печатная форма счёта на оплату (открывается в новой вкладке, печать через браузер). -->
<template>
  <div class="inv-print">
    <div class="inv-print__toolbar no-print">
      <div class="inv-print__nav">
        <NuxtLink to="/cabinet/invoices" class="inv-print__link">
          ← К списку счетов
        </NuxtLink>
        <NuxtLink v-if="invoice" :to="`/cabinet/invoices/${invoice.id}`" class="inv-print__link">
          Открыть счёт
        </NuxtLink>
      </div>
      <div class="inv-print__actions">
        <button
          v-if="invoice"
          type="button"
          class="inv-print__btn inv-print__btn--ghost"
          @click="copyRequisites"
        >
          <Icon name="mdi:content-copy" size="16" /> Скопировать реквизиты
        </button>
        <button v-if="invoice" type="button" class="inv-print__btn" @click="printPage">
          <Icon name="mdi:printer-outline" size="16" /> Печать / PDF
        </button>
      </div>
    </div>

    <!-- Предупреждения о проблемных данных — только на экране, на печать не идут -->
    <div v-if="warnings.length" class="inv-print__warnings no-print">
      <div v-for="warning in warnings" :key="warning" class="inv-print__warning">
        <Icon name="mdi:alert-outline" size="15" />
        <span>{{ warning }}</span>
      </div>
    </div>

    <div v-if="loading" class="inv-print__state">Загрузка счёта…</div>
    <div v-else-if="error" class="inv-print__state inv-print__state--error">{{ error }}</div>
    <PagesCabinetInvoicesDocument v-else-if="invoice" :invoice="invoice" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import type { InvoiceDTO } from 'shared/types/invoices'
import {
  BUYER_STATUS_LABELS,
  INVOICE_STATUS_HINTS,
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

/**
 * Заголовок вкладки = имя PDF: браузер при сохранении страницы в PDF
 * берёт заголовок документа, поэтому после загрузки ставим «Счёт № … от …».
 */
const pageTitle = computed(() => (
  invoice.value
    ? `Счёт № ${invoice.value.number} от ${formatDateRu(invoice.value.invoiceDate)}`
    : 'Счёт на оплату — печать'
))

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

function printPage() {
  window.print()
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

onMounted(async () => {
  try {
    const id = Number(route.params.id)
    if (!Number.isFinite(id) || id <= 0) {
      throw new Error('Неверный ID счёта')
    }
    const res = await api.get<{ invoice: InvoiceDTO }>(`/api/invoices/${id}`)
    invoice.value = res.invoice
  } catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Не удалось загрузить счёт'
  } finally {
    loading.value = false
  }
})
</script>

<style lang="scss">
.inv-print {
  min-height: 100vh;
  background: #e9edf2;
  padding: 16px 16px 32px;

  &__toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    max-width: 210mm;
    margin: 0 auto 12px;
  }

  &__nav {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 16px;
  }

  &__actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__link {
    color: #0f5c8c;
    font-size: 14px;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 16px;
    border: none;
    border-radius: 8px;
    background: #0f172a;
    color: #ffffff;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.2s ease;

    &:hover {
      background: #1e3a52;
    }

    &--ghost {
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #c6d0db;

      &:hover {
        background: #f2f6fa;
      }
    }
  }

  &__warnings {
    max-width: 210mm;
    margin: 0 auto 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__warning {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 8px;
    background: #fff4e5;
    border: 1px solid #f0c48a;
    color: #8a5300;
    font-size: 13px;
    line-height: 1.35;
  }

  &__state {
    max-width: 210mm;
    margin: 0 auto;
    padding: 40px 16px;
    text-align: center;
    color: #4a5568;
    font-size: 14px;

    &--error {
      color: #c62828;
    }
  }
}

@media print {
  // Поля страницы задаёт сам лист счёта (.doc__sheet, 14/12 мм — как в превью),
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
