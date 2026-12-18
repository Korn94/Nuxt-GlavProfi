<!-- app/components/pages/Cabinet/Invoices/Document.vue -->
<template>
  <div class="doc">
    <div class="doc__sheet">
      <!-- Водяной знак: отменённый счёт нельзя принять за действующий документ -->
      <div v-if="watermark" class="doc__watermark" aria-hidden="true">{{ watermark }}</div>

      <h1 class="doc__title">
        Счёт на оплату № {{ invoice.number }} от {{ formatDateRu(invoice.invoiceDate) }} г.
      </h1>

      <!-- Банковские реквизиты поставщика -->
      <table class="doc__grid doc__bank">
        <tbody>
          <tr>
            <td rowspan="2" class="doc__bank-label">Банк получателя</td>
            <td class="doc__bank-key">БИК</td>
            <td class="doc__bank-val doc__mono">{{ invoice.bankBik || '—' }}</td>
            <td rowspan="2" class="doc__bank-name">{{ invoice.bankName || '—' }}</td>
          </tr>
          <tr>
            <td class="doc__bank-key">Сч. №</td>
            <td class="doc__bank-val doc__mono">{{ invoice.bankCorrAccount || '—' }}</td>
          </tr>
        </tbody>
      </table>

      <table class="doc__grid doc__recipient">
        <tbody>
          <tr>
            <td class="doc__bank-key">ИНН</td>
            <td class="doc__bank-val doc__mono">{{ invoice.sellerInn || '—' }}</td>
            <td class="doc__bank-key">КПП</td>
            <td class="doc__bank-val doc__mono">{{ invoice.sellerKpp || '—' }}</td>
          </tr>
          <tr>
            <td class="doc__bank-key">Получатель</td>
            <td colspan="3" class="doc__recipient-name">{{ recipientName }}</td>
          </tr>
          <tr>
            <td class="doc__bank-key">Сч. №</td>
            <td colspan="3" class="doc__bank-val doc__mono">{{ invoice.bankAccount || '—' }}</td>
          </tr>
        </tbody>
      </table>

      <!-- Полные реквизиты поставщика: в банковском блоке — краткое имя, как в банке -->
      <div v-if="sellerDetails.length" class="doc__seller">
        <div v-for="row in sellerDetails" :key="row.label" class="doc__seller-row">
          <span class="doc__party-label">{{ row.label }}:</span>
          <span>{{ row.value }}</span>
        </div>
      </div>

      <!-- Покупатель -->
      <div class="doc__party">
        <div class="doc__party-line">
          <span class="doc__party-label">Покупатель:</span>
          <span class="doc__party-value">{{ buyerShortName }}</span>
        </div>
        <div v-if="buyerFullNameExtra" class="doc__party-full">{{ buyerFullNameExtra }}</div>
        <div v-if="buyerMeta.length" class="doc__party-meta">
          <span v-for="item in buyerMeta" :key="item">{{ item }}</span>
        </div>
        <div v-if="invoice.buyerAddress" class="doc__party-meta">
          <span>Адрес: {{ invoice.buyerAddress }}</span>
        </div>
      </div>

      <!-- Основание (договор) -->
      <p v-if="basisText" class="doc__basis">
        <span class="doc__party-label">Основание:</span>
        {{ basisText }}
      </p>

      <!-- Таблица позиций -->
      <table class="doc__items">
        <thead>
          <tr>
            <th class="col-num">№ п/п</th>
            <th>Товары (работы, услуги)</th>
            <th class="col-unit">Ед. изм.</th>
            <th class="col-qty">Кол-во</th>
            <th class="col-price">Цена</th>
            <th class="col-sum">Сумма</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, idx) in invoice.items" :key="item.id">
            <td class="col-num">{{ idx + 1 }}</td>
            <td>{{ item.name }}</td>
            <td class="col-unit">{{ item.unit || '—' }}</td>
            <td class="col-qty">{{ formatQty(item.quantity) }}</td>
            <td class="col-price">{{ formatAmount(item.unitPrice) }}</td>
            <td class="col-sum">{{ formatAmount(item.amount) }}</td>
          </tr>
          <tr v-if="!invoice.items.length">
            <td colspan="6" class="doc__empty">Позиции не добавлены</td>
          </tr>
        </tbody>
      </table>

      <p v-if="invoice.vatEnabled" class="doc__vat-note">
        Цены и суммы позиций указаны без НДС.
      </p>

      <!-- Итоги -->
      <div class="doc__totals">
        <div class="doc__totals-row">
          <span>Итого:</span>
          <span class="doc__totals-val">{{ formatAmount(invoice.subtotal) }} ₽</span>
        </div>
        <div v-if="invoice.vatEnabled" class="doc__totals-row">
          <span>В том числе НДС {{ formatVatRate(invoice.vatRate) }}:</span>
          <span class="doc__totals-val">{{ formatAmount(invoice.vatAmount) }} ₽</span>
        </div>
        <div v-else class="doc__totals-row">
          <span>НДС:</span>
          <span class="doc__totals-val">Без НДС</span>
        </div>
        <div class="doc__totals-row doc__totals-row--grand">
          <span>Всего к оплате:</span>
          <span class="doc__totals-val">{{ formatAmount(invoice.total) }} ₽</span>
        </div>
      </div>

      <p class="doc__words">
        <span class="doc__party-label">Сумма прописью:</span>
        {{ words }}
      </p>

      <p v-if="invoice.paymentPurpose" class="doc__purpose">
        <span class="doc__party-label">Назначение платежа:</span>
        {{ invoice.paymentPurpose }}
      </p>

      <!-- Подпись, срок действия счёта и QR для оплаты -->
      <div class="doc__footer">
        <div class="doc__sign-col">
          <div class="doc__sign">
            <span class="doc__sign-post">{{ invoice.sellerSignaturePost }}</span>
            <span class="doc__sign-line" />
            <span class="doc__sign-name">/ {{ invoice.sellerSignatory }} /</span>
          </div>
          <p class="doc__valid">{{ validityText }}</p>
        </div>

        <!-- SVG генерируется локально из реквизитов счёта (uqr), v-html безопасен -->
        <aside v-if="qrSvg" class="doc__qr">
          <div class="doc__qr-code" v-html="qrSvg" />
          <div class="doc__qr-caption">Для оплаты отсканируйте QR-код в приложении банка</div>
        </aside>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { renderSVG } from 'uqr'
import type { InvoiceDTO } from 'shared/types/invoices'
import {
  formatAmount,
  formatDateRu,
  invoiceValidityText,
} from 'shared/utils/invoiceFormat'
import { amountInWords } from 'shared/utils/amountInWords'
import { buildInvoicePaymentQr } from 'shared/utils/invoiceQr'

const props = defineProps<{ invoice: InvoiceDTO }>()

const words = computed(() => amountInWords(props.invoice.total))
const validityText = computed(() => invoiceValidityText())

/** Пометка «не действующий документ» — только для отменённого счёта */
const watermark = computed(() => (props.invoice.status === 'cancelled' ? 'ОТМЕНЁН' : ''))

/** В банковском блоке — краткое имя (как в банке), полное — строкой ниже */
const recipientName = computed(() => props.invoice.sellerName || props.invoice.sellerFullName || '—')

interface DetailRow {
  label: string
  value: string
}

/** Полные реквизиты поставщика (полное имя — если отличается от краткого, ОГРН/ОГРНИП, адрес) */
const sellerDetails = computed<DetailRow[]>(() => {
  const { sellerFullName, sellerName, sellerOgrn, sellerOgrnLabel, sellerAddress } = props.invoice
  const rows: DetailRow[] = []

  if (sellerFullName && sellerFullName !== sellerName) {
    rows.push({ label: 'Полное наименование', value: sellerFullName })
  }
  if (sellerOgrn) {
    rows.push({ label: sellerOgrnLabel || 'ОГРН', value: sellerOgrn })
  }
  if (sellerAddress) {
    rows.push({ label: 'Адрес', value: sellerAddress })
  }
  return rows
})

const buyerShortName = computed(() => props.invoice.buyerName || props.invoice.buyerFullName || '—')

/** Полное наименование покупателя — отдельной строкой, только если отличается от краткого */
const buyerFullNameExtra = computed(() => {
  const full = props.invoice.buyerFullName
  if (!full || full === props.invoice.buyerName) return ''
  return full
})

const buyerOgrnLabel = computed(() => (props.invoice.buyerType === 'INDIVIDUAL' ? 'ОГРНИП' : 'ОГРН'))

const buyerMeta = computed<string[]>(() => {
  const { buyerInn, buyerKpp, buyerOgrn } = props.invoice
  const items: string[] = []
  if (buyerInn) items.push(`ИНН ${buyerInn}`)
  if (buyerKpp) items.push(`КПП ${buyerKpp}`)
  if (buyerOgrn) items.push(`${buyerOgrnLabel.value} ${buyerOgrn}`)
  return items
})

/** Основание платежа — договор из полей счёта */
const basisText = computed(() => {
  const number = (props.invoice.contractNumber || '').trim()
  const date = formatDateRu(props.invoice.contractDate)
  if (!number && !date) return ''
  if (number && date) return `Договор № ${number} от ${date}`
  if (number) return `Договор № ${number}`
  return `Договор от ${date}`
})

/** QR по ГОСТ Р 56042-2014 (СТ QR): пустая строка, если реквизитов для оплаты не хватает */
const qrSvg = computed(() => {
  const payload = buildInvoicePaymentQr(props.invoice)
  if (!payload) return ''
  return renderSVG(payload, {
    ecc: 'M',
    border: 1,
    pixelSize: 14,
    blackColor: '#111111',
    whiteColor: '#ffffff',
  })
})

function formatQty(value: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(Number(value) || 0)
}

function formatVatRate(rate: number): string {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(Number(rate) || 0)}%`
}
</script>

<style lang="scss" scoped>
.doc {
  display: flex;
  justify-content: center;
  padding: 16px 0 32px;

  &__sheet {
    position: relative;
    width: 210mm;
    max-width: 100%;
    min-height: 297mm;
    box-sizing: border-box;
    padding: 14mm 12mm;
    background: #ffffff;
    color: #111111;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 12px;
    line-height: 1.45;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.25);
  }

  // Водяной знак «ОТМЕНЁН»: бледный, чтобы не мешал читать,
  // но документ нельзя было принять за действующий счёт.
  &__watermark {
    position: absolute;
    top: 95mm;
    left: 50%;
    transform: translate(-50%, -50%) rotate(-32deg);
    z-index: 1;
    font-size: 92px;
    font-weight: 800;
    letter-spacing: 0.08em;
    line-height: 1;
    color: rgba(17, 17, 17, 0.09);
    white-space: nowrap;
    pointer-events: none;
    user-select: none;
  }

  &__title {
    margin: 0 0 18px;
    font-size: 18px;
    font-weight: 700;
    text-align: left;
  }

  &__grid {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 12px;

    td {
      border: 1px solid #111111;
      padding: 5px 8px;
      vertical-align: middle;
    }
  }

  &__bank-label {
    width: 22%;
    font-weight: 700;
    text-align: center;
    vertical-align: middle;
  }

  &__bank-key {
    width: 12%;
    font-weight: 700;
    white-space: nowrap;
  }

  &__bank-val {
    width: 32%;
    white-space: nowrap;
  }

  &__bank-name {
    width: 34%;
    font-weight: 700;
    text-align: center;
  }

  &__recipient-name {
    font-weight: 700;
  }

  &__mono {
    font-family: 'Courier New', Courier, monospace;
    font-size: 12px;
    letter-spacing: 0.01em;
  }

  &__party {
    margin: 12px 0 8px;
  }

  &__party-line {
    margin-bottom: 3px;
  }

  &__party-label {
    font-weight: 700;
  }

  &__party-value {
    font-weight: 600;
  }

  &__party-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    color: #333333;
    font-size: 11.5px;
  }

  &__party-full {
    margin: -1px 0 3px;
    color: #333333;
    font-size: 11.5px;
  }

  // Полные реквизиты поставщика (полное наименование, ОГРН/ОГРНИП, адрес)
  &__seller {
    margin: 0 0 10px;
    font-size: 11.5px;
    line-height: 1.45;
  }

  &__seller-row {
    margin-bottom: 1px;
  }

  &__basis {
    margin: 6px 0 12px;
    font-size: 12px;
  }

  &__purpose {
    margin: 6px 0 14px;
    padding: 6px 8px;
    background: #f5f5f5;
    border-left: 3px solid #999999;
  }

  &__items {
    width: 100%;
    border-collapse: collapse;
    margin-top: 6px;

    th,
    td {
      border: 1px solid #111111;
      padding: 5px 7px;
      vertical-align: top;
    }

    th {
      background: #f2f2f2;
      font-weight: 700;
      text-align: center;
      font-size: 11.5px;
    }

    td {
      font-size: 12px;
    }
  }

  &__empty {
    text-align: center;
    color: #777777;
  }

  &__totals {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    margin-top: 12px;

    &-row {
      display: flex;
      justify-content: space-between;
      gap: 24px;
      min-width: 280px;
      font-size: 12.5px;

      &--grand {
        margin-top: 4px;
        padding-top: 5px;
        border-top: 1px solid #111111;
        font-size: 14px;
        font-weight: 700;
      }
    }

    &-val {
      font-weight: 700;
      white-space: nowrap;
    }
  }

  &__vat-note {
    margin: 6px 0 0;
    color: #444444;
    font-size: 11px;
  }

  &__words {
    margin: 12px 0 0;
    font-size: 12px;
  }

  // Подвал: подпись и срок действия слева, QR для оплаты справа
  &__footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-top: 30px;
  }

  &__sign-col {
    flex: 1 1 auto;
    min-width: 0;
  }

  &__sign {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    font-size: 12.5px;

    &-post {
      flex: 0 0 auto;
      white-space: nowrap;
    }

    &-line {
      flex: 1 1 auto;
      min-width: 80px;
      border-bottom: 1px solid #111111;
      margin-bottom: 2px;
    }

    &-name {
      flex: 0 0 auto;
      white-space: nowrap;
    }
  }

  &__valid {
    margin: 10px 0 0;
    color: #333333;
    font-size: 11px;
  }

  // QR по ГОСТ Р 56042-2014 (СТ QR) для оплаты в приложении банка
  &__qr {
    flex: 0 0 auto;
    width: 30mm;
    text-align: center;

    &-code {
      width: 30mm;
      height: 30mm;

      // SVG из v-html не получает scoped-атрибут — пробиваем через :deep
      :deep(svg) {
        display: block;
        width: 100%;
        height: 100%;
      }
    }

    &-caption {
      margin-top: 3px;
      color: #333333;
      font-size: 8.5px;
      line-height: 1.25;
    }
  }
}

.col-num { width: 44px; text-align: center; }
.col-unit { width: 60px; text-align: center; }
.col-qty { width: 76px; text-align: right; white-space: nowrap; }
.col-price { width: 100px; text-align: right; white-space: nowrap; }
.col-sum { width: 110px; text-align: right; white-space: nowrap; }

// Узкие экраны: лист A4 не сжимаем (иначе мелко и нечитаемо) — горизонтальный скролл
@media screen and (max-width: 900px) {
  .doc {
    justify-content: flex-start;
    overflow-x: auto;
    padding: 12px 0 24px;

    &__sheet {
      flex: 0 0 auto;
      min-width: 210mm;
      max-width: none;
      margin: 0 12px;
    }
  }
}

@media print {
  .doc {
    padding: 0;
    display: block;
  }

  // Печатный лист = лист превью: ширина A4 и те же поля 14/12 мм.
  // `width: 100%` (а не 210mm) вместе с `@page { margin: 0 }` (см. print/[id].vue)
  // даёт ровно ту же геометрию, что и в превью, и не вылезает за страницу,
  // даже если в диалоге печати заданы собственные поля.
  // `box-decoration-break: clone` — чтобы поля повторялись на 2-й и следующих
  // страницах длинного счёта.
  .doc__sheet {
    width: 100%;
    max-width: none;
    min-height: auto;
    margin: 0;
    padding: 14mm 12mm;
    box-shadow: none;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
    // Печатаем фоны (шапка таблицы, назначение платежа, водяной знак) —
    // свойство наследуется всеми потомками листа.
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  // Длинный счёт: шапка таблицы повторяется на каждой странице,
  // строки, итоги, подпись и QR не разрываются посередине.
  .doc__items {
    thead {
      display: table-header-group;
    }

    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    td {
      overflow-wrap: break-word;
    }
  }

  .doc__totals,
  .doc__words,
  .doc__purpose,
  .doc__basis,
  .doc__footer {
    break-inside: avoid;
    page-break-inside: avoid;
  }
}
</style>
