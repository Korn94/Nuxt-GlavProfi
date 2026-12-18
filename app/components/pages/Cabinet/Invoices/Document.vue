<!-- app/components/pages/Cabinet/Invoices/Document.vue -->
<template>
  <div class="doc">
    <div class="doc__sheet">
      <h1 class="doc__title">
        Счёт на оплату № {{ invoice.number }} от {{ formatDateRu(invoice.invoiceDate) }}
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
            <td colspan="3" class="doc__recipient-name">{{ invoice.sellerFullName || invoice.sellerName }}</td>
          </tr>
          <tr>
            <td class="doc__bank-key">Сч. №</td>
            <td colspan="3" class="doc__bank-val doc__mono">{{ invoice.bankAccount || '—' }}</td>
          </tr>
        </tbody>
      </table>

      <div class="doc__party">
        <div class="doc__party-line">
          <span class="doc__party-label">Покупатель:</span>
          <span class="doc__party-value">{{ invoice.buyerFullName || invoice.buyerName }}</span>
        </div>
        <div class="doc__party-meta">
          <span v-if="invoice.buyerInn">ИНН {{ invoice.buyerInn }}</span>
          <span v-if="invoice.buyerKpp">КПП {{ invoice.buyerKpp }}</span>
          <span v-if="invoice.buyerAddress">{{ invoice.buyerAddress }}</span>
        </div>
      </div>

      <p v-if="invoice.paymentPurpose" class="doc__purpose">
        <span class="doc__party-label">Назначение платежа:</span>
        {{ invoice.paymentPurpose }}
      </p>

      <!-- Таблица позиций -->
      <table class="doc__items">
        <thead>
          <tr>
            <th class="col-num">№</th>
            <th>Наименование</th>
            <th class="col-unit">Ед.</th>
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

      <!-- Итоги -->
      <div class="doc__totals">
        <div class="doc__totals-row">
          <span>Итого:</span>
          <span class="doc__totals-val">{{ formatAmount(invoice.subtotal) }} ₽</span>
        </div>
        <div v-if="invoice.vatEnabled" class="doc__totals-row">
          <span>НДС {{ formatVatRate(invoice.vatRate) }}:</span>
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

      <p class="doc__words">{{ words }}</p>

      <p v-if="invoice.comment" class="doc__comment">Комментарий: {{ invoice.comment }}</p>

      <!-- Подпись -->
      <div class="doc__sign">
        <span class="doc__sign-post">{{ invoice.sellerSignaturePost }}</span>
        <span class="doc__sign-line" />
        <span class="doc__sign-name">/ {{ invoice.sellerSignatory }} /</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { InvoiceDTO } from 'shared/types/invoices'
import { formatAmount, formatDateRu } from 'shared/utils/invoiceFormat'
import { amountInWords } from 'shared/utils/amountInWords'

const props = defineProps<{ invoice: InvoiceDTO }>()

const words = computed(() => amountInWords(props.invoice.total))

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

  &__words {
    margin: 12px 0 0;
    font-size: 12px;
    font-style: italic;
  }

  &__comment {
    margin: 8px 0 0;
    font-size: 11.5px;
    color: #333333;
  }

  &__sign {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    margin-top: 36px;
    font-size: 12.5px;

    &-post {
      white-space: nowrap;
    }

    &-line {
      flex: 0 0 200px;
      border-bottom: 1px solid #111111;
      margin-bottom: 2px;
    }

    &-name {
      white-space: nowrap;
    }
  }
}

.col-num { width: 34px; text-align: center; }
.col-unit { width: 60px; text-align: center; }
.col-qty { width: 76px; text-align: right; white-space: nowrap; }
.col-price { width: 100px; text-align: right; white-space: nowrap; }
.col-sum { width: 110px; text-align: right; white-space: nowrap; }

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
  }

  // Длинный счёт: шапка таблицы повторяется на каждой странице,
  // строки, итоги и подпись не разрываются посередине.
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
  .doc__comment,
  .doc__sign {
    break-inside: avoid;
    page-break-inside: avoid;
  }
}
</style>
