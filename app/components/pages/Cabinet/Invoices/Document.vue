<!-- app/components/pages/Cabinet/Invoices/Document.vue -->
<!--
  Печатная форма счёта на оплату: лист A4 (210×297 мм) одинаково выглядит
  в предпросмотре на экране и на печати/в PDF. Данные и юридически значимые
  блоки не меняются — оформление только визуальное.
-->
<template>
  <div class="doc">
    <div class="doc__sheet">
      <!-- Водяной знак: отменённый счёт нельзя принять за действующий документ -->
      <div v-if="watermark" class="doc__watermark" aria-hidden="true">{{ watermark }}</div>

      <!-- Шапка: логотип с названием компании слева, название и номер документа справа -->
      <header class="doc__head">
        <div class="doc__brand">
          <img class="doc__logo" src="/favicon.ico" alt="ГлавПрофи" width="48" height="48">
          <div class="doc__brand-text">
            <div class="doc__brand-name">ГлавПрофи</div>
            <div class="doc__brand-tagline">Ремонт коммерческих помещений</div>
          </div>
        </div>
        <div class="doc__heading">
          <div class="doc__eyebrow">Счёт на оплату</div>
          <h1 class="doc__title">
            № {{ invoice.number }}
            <span class="doc__title-date">от {{ formatDateRu(invoice.invoiceDate) }} г.</span>
          </h1>
        </div>
      </header>

      <!-- Банковские реквизиты поставщика -->
      <table class="doc__grid doc__bank">
        <tbody>
          <tr>
            <td rowspan="2" class="doc__bank-label">Банк получателя</td>
            <td class="doc__bank-key">БИК</td>
            <td class="doc__bank-val doc__num">{{ invoice.bankBik || '—' }}</td>
            <td rowspan="2" class="doc__bank-name">{{ invoice.bankName || '—' }}</td>
          </tr>
          <tr>
            <td class="doc__bank-key">Сч. №</td>
            <td class="doc__bank-val doc__num">{{ invoice.bankAccount || '—' }}</td>
          </tr>
        </tbody>
      </table>

      <table class="doc__grid doc__recipient" :class="{ 'doc__recipient--corr': invoice.showCorrAccount }">
        <tbody>
          <tr>
            <td class="doc__bank-key">ИНН</td>
            <td class="doc__bank-val doc__num">{{ invoice.sellerInn || '—' }}</td>
            <td class="doc__bank-key">КПП</td>
            <td class="doc__bank-val doc__num">{{ invoice.sellerKpp || '—' }}</td>
          </tr>
          <tr>
            <td class="doc__bank-key">Получатель</td>
            <td colspan="3" class="doc__recipient-name">{{ recipientName }}</td>
          </tr>
          <!-- Счета в бланке поменяны местами: р/с (40…) — в блоке банка.
               Кор. счёт (30…) печатается только по галочке в редакторе счёта
               («Показывать кор. счёт в печатной форме») — нужен редко. -->
          <tr v-if="invoice.showCorrAccount">
            <td class="doc__bank-key">Кор. Сч. №</td>
            <td colspan="3" class="doc__bank-val doc__num">{{ invoice.bankCorrAccount || '—' }}</td>
          </tr>
        </tbody>
      </table>

      <!-- Поставщик и покупатель: две карточки в одном стиле —
           залитая шапка (роль + имя), ниже полное наименование, ИНН/КПП/ОГРН и адрес -->
      <div class="doc__parties">
        <section class="doc__card">
          <div class="doc__card-head">
            <h2 class="doc__card-title">Поставщик</h2>
            <div class="doc__card-value doc__card-value--lead">{{ sellerShortName }}</div>
          </div>
          <div class="doc__card-body">
            <div v-if="sellerFullNameExtra" class="doc__card-note">{{ sellerFullNameExtra }}</div>
            <div v-if="sellerMeta.length" class="doc__card-meta">
              <span v-for="item in sellerMeta" :key="item">{{ item }}</span>
            </div>
            <div v-if="invoice.sellerAddress" class="doc__card-row">
              <div class="doc__card-label">Адрес</div>
              <div class="doc__card-value">{{ invoice.sellerAddress }}</div>
            </div>
          </div>
        </section>

        <section class="doc__card">
          <div class="doc__card-head">
            <h2 class="doc__card-title">Покупатель</h2>
            <div class="doc__card-value doc__card-value--lead">{{ buyerShortName }}</div>
          </div>
          <div class="doc__card-body">
            <div v-if="buyerFullNameExtra" class="doc__card-note">{{ buyerFullNameExtra }}</div>
            <div v-if="buyerMeta.length" class="doc__card-meta">
              <span v-for="item in buyerMeta" :key="item">{{ item }}</span>
            </div>
            <div v-if="invoice.buyerAddress" class="doc__card-row">
              <div class="doc__card-label">Адрес</div>
              <div class="doc__card-value">{{ invoice.buyerAddress }}</div>
            </div>
          </div>
        </section>
      </div>

      <!-- Основание (договор) -->
      <p v-if="basisText" class="doc__basis">
        <span class="doc__basis-label">Основание:</span>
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
          <template v-for="row in itemRows" :key="row.item.id">
            <!-- Заголовок раздела: строка на всю ширину таблицы, без номера -->
            <tr v-if="row.item.isHeading" class="doc__items-heading">
              <td colspan="6">{{ row.item.name }}</td>
            </tr>
            <tr v-else>
              <td class="col-num">{{ row.number }}</td>
              <td>{{ row.item.name }}</td>
              <td class="col-unit">{{ row.item.unit || '—' }}</td>
              <td class="col-qty">{{ formatQty(row.item.quantity) }}</td>
              <td class="col-price">{{ formatAmount(row.item.unitPrice) }}</td>
              <td class="col-sum">{{ formatAmount(row.item.amount) }}</td>
            </tr>
          </template>
          <tr v-if="!hasRealItems">
            <td colspan="6" class="doc__empty">Позиции не добавлены</td>
          </tr>
        </tbody>
      </table>

      <p v-if="invoice.vatEnabled" class="doc__vat-note">
        Цены и суммы позиций указаны без НДС.
      </p>

      <!-- Итоги: суммы справа, «Всего к оплате» — выделенной плашкой -->
      <div class="doc__totals">
        <div class="doc__totals-row">
          <span>Итого</span>
          <span class="doc__totals-val">{{ formatAmount(invoice.subtotal) }} ₽</span>
        </div>
        <div v-if="invoice.vatEnabled" class="doc__totals-row">
          <span>В том числе НДС {{ formatVatRate(invoice.vatRate) }}</span>
          <span class="doc__totals-val">{{ formatAmount(invoice.vatAmount) }} ₽</span>
        </div>
        <div v-else class="doc__totals-row">
          <span>НДС</span>
          <span class="doc__totals-val">Без НДС</span>
        </div>
        <div class="doc__totals-row doc__totals-row--grand">
          <span>Всего к оплате</span>
          <span class="doc__totals-val">{{ formatAmount(invoice.total) }} ₽</span>
        </div>
      </div>

      <!-- Сумма прописью — обычной строкой, без плашки -->
      <p class="doc__words">
        <span class="doc__words-label">Сумма прописью:</span>
        {{ words }}
      </p>

      <!-- Назначение платежа — инфо-блок с акцентной полосой слева -->
      <div v-if="invoice.paymentPurpose" class="doc__note">
        <div class="doc__note-label">Назначение платежа</div>
        <div class="doc__note-text">{{ invoice.paymentPurpose }}</div>
      </div>

      <!-- Подпись, срок действия счёта и QR для оплаты -->
      <footer class="doc__footer">
        <div class="doc__sign-col">
          <div class="doc__sign">
            <span class="doc__sign-post">{{ invoice.sellerSignaturePost }}</span>
            <span class="doc__sign-line">
              <!-- Подпись: лежит поверх пунктирной линии (только в варианте «с подписью и печатью») -->
              <img
                v-if="showSignature"
                class="doc__sign-image"
                :src="signatureSrc"
                alt=""
                aria-hidden="true"
              >
            </span>
            <span class="doc__sign-name">/ {{ invoice.sellerSignatory }} /</span>
            <!-- Печать: перекрывает правую часть линии и ФИО, как на бумажном счёте -->
            <img
              v-if="showStamp"
              class="doc__sign-stamp"
              :src="stampSrc"
              alt=""
              aria-hidden="true"
            >
          </div>
          <p class="doc__valid">{{ validityText }}</p>
        </div>

        <!-- SVG генерируется локально из реквизитов счёта (uqr), v-html безопасен -->
        <aside v-if="qrSvg" class="doc__qr">
          <div class="doc__qr-code" v-html="qrSvg" />
          <div class="doc__qr-caption">
            <span class="doc__qr-title">Оплата по QR-коду</span>
            Отсканируйте в приложении банка
          </div>
        </aside>
      </footer>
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

const props = defineProps<{
  invoice: InvoiceDTO
  /**
   * Подписанный вариант документа (печать/PDF «с подписью и печатью»).
   * Картинки приходят с сервера (data URL из /api/invoices/print-assets),
   * в публичном доступе их нет.
   */
  signed?: boolean
  /** data URL подписи */
  signatureSrc?: string
  /** data URL печати */
  stampSrc?: string
}>()

/** Подпись показываем, только если включён подписанный вариант и картинка загружена */
const showSignature = computed(() => Boolean(props.signed && props.signatureSrc))

/** Печать — то же условие */
const showStamp = computed(() => Boolean(props.signed && props.stampSrc))

const words = computed(() => amountInWords(props.invoice.total))
const validityText = computed(() => invoiceValidityText())

/**
 * Строки таблицы позиций: заголовки разделов идут без номера,
 * реальные позиции нумеруются сквозным порядком (1, 2, 3…).
 */
const itemRows = computed(() => {
  let number = 0
  return props.invoice.items.map(item => ({
    item,
    number: item.isHeading ? null : ++number,
  }))
})

/** Есть ли в счёте хотя бы одна реальная позиция (заголовки не считаются) */
const hasRealItems = computed(() => props.invoice.items.some(item => !item.isHeading))

/** Пометка «не действующий документ» — только для отменённого счёта */
const watermark = computed(() => (props.invoice.status === 'cancelled' ? 'ОТМЕНЁН' : ''))

/** В банковском блоке — краткое имя (как в банке), полное — строкой ниже */
const recipientName = computed(() => props.invoice.sellerName || props.invoice.sellerFullName || '—')

const sellerShortName = computed(() => props.invoice.sellerName || props.invoice.sellerFullName || '—')

/** Полное наименование поставщика — отдельной строкой, только если отличается от краткого */
const sellerFullNameExtra = computed(() => {
  const full = props.invoice.sellerFullName
  if (!full || full === props.invoice.sellerName) return ''
  return full
})

const sellerMeta = computed<string[]>(() => {
  const { sellerInn, sellerKpp, sellerOgrn, sellerOgrnLabel } = props.invoice
  const items: string[] = []
  if (sellerInn) items.push(`ИНН ${sellerInn}`)
  if (sellerKpp) items.push(`КПП ${sellerKpp}`)
  if (sellerOgrn) items.push(`${sellerOgrnLabel || 'ОГРН'} ${sellerOgrn}`)
  return items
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
// Палитра листа: тёмный текст, приглушённые подписи, мягкие линии, акцент бренда
$ink: #10151c;
$ink-soft: #33404f;
$muted: #5a6678;
$faint: #7a8698;
$line: #cfd8e4;
$line-soft: #e2e8f0;
$panel: #f6f9fc;
$accent: #00c3f5;
$accent-deep: #0b7ea8;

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
    padding: 14mm 12mm 12mm;
    background: #ffffff;
    color: $ink;
    font-family: 'Rubik', Arial, Helvetica, sans-serif;
    font-size: 12px;
    line-height: 1.5;
    border-radius: 6px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 14px 36px rgba(15, 23, 42, 0.16);

    // Фирменная полоса по верхнему краю листа (печатается: print-color-adjust exact)
    &::before {
      content: '';
      position: absolute;
      top: 0;
      right: 0;
      left: 0;
      height: 4px;
      border-radius: 6px 6px 0 0;
      background: linear-gradient(90deg, $accent 0%, $accent-deep 100%);
    }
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
    color: rgba(16, 21, 28, 0.08);
    white-space: nowrap;
    pointer-events: none;
    user-select: none;
  }

  // Шапка: логотип слева, «Счёт на оплату» + номер и дата справа
  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid $line-soft;
  }

  // Бренд слева: иконка + «ГлавПрофи» и подпись в две строки
  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  &__logo {
    flex: 0 0 auto;
    display: block;
    width: 48px;
    height: 48px;
    border-radius: 8px;
  }

  &__brand-text {
    min-width: 0;
  }

  &__brand-name {
    color: $ink;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.2;
  }

  &__brand-tagline {
    margin-top: 1px;
    color: $muted;
    font-size: 11px;
    line-height: 1.3;
  }

  &__heading {
    min-width: 0;
    text-align: right;
  }

  &__eyebrow {
    margin-bottom: 2px;
    color: $accent-deep;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  &__title {
    margin: 0;
    color: $ink;
    font-size: 21px;
    font-weight: 700;
    line-height: 1.25;
  }

  &__title-date {
    margin-left: 6px;
    color: $muted;
    font-size: 13px;
    font-weight: 400;
    white-space: nowrap;
  }

  &__grid {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 8px;

    td {
      border: 1px solid $line;
      padding: 5px 8px;
      vertical-align: middle;
    }
  }

  &__bank-label {
    width: 22%;
    background: $panel;
    color: $muted;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    line-height: 1.35;
    text-align: center;
    text-transform: uppercase;
  }

  &__bank-key {
    background: $panel;
    color: $muted;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  &__bank-val {
    white-space: nowrap;
  }

  &__bank-name {
    width: 34%;
    font-weight: 600;
    text-align: center;
  }

  &__recipient-name {
    font-weight: 700;
  }

  &__num {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
  }

  // Ширины колонок банковского блока и блока получателя
  &__bank {
    .doc__bank-key { width: 14%; }
    .doc__bank-val { width: 30%; }
  }

  &__recipient {
    .doc__bank-key { width: 14%; }

    // Когда показан «Кор. Сч. №», колонка подписи шире — подпись длиннее
    &--corr .doc__bank-key { width: 18%; }
  }

  // Поставщик и покупатель — две карточки рядом (на узком месте сложатся в колонку)
  &__parties {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
    gap: 8px;
    margin: 10px 0 8px;
  }

  // Карточка: скруглённые углы, без заливки; overflow скрывает углы шапки
  &__card {
    border: 1px solid $line;
    border-radius: 8px;
    background: #ffffff;
    overflow: hidden;
  }

  // Шапка карточки с заливкой (как шапка таблицы позиций): роль + имя
  &__card-head {
    padding: 6px 11px 7px;
    background: #eef4fa;
    border-bottom: 1px solid $line;
  }

  &__card-body {
    padding: 8px 11px 9px;
  }

  &__card-title {
    margin: 0 0 1px;
    color: $muted;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  &__card-row {
    margin-top: 4px;
  }

  &__card-label {
    margin-bottom: 1px;
    color: $faint;
    font-size: 10px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  &__card-value {
    color: $ink;
    font-size: 11.5px;
    line-height: 1.45;

    &--lead {
      margin-top: 0;
      font-size: 12.5px;
      font-weight: 700;
    }
  }

  &__card-note {
    margin-top: 2px;
    color: $ink-soft;
    font-size: 11px;
    line-height: 1.45;
  }

  &__card-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin-top: 5px;
    color: $ink-soft;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  &__basis {
    margin: 0 0 10px;
    color: $ink-soft;
    font-size: 12px;
  }

  &__basis-label {
    color: $muted;
    font-weight: 700;
  }

  &__items {
    width: 100%;
    border-collapse: collapse;
    margin-top: 4px;

    th,
    td {
      border: 1px solid $line;
      padding: 6px 8px;
      vertical-align: top;
    }

    th {
      background: #eef4fa;
      border-bottom: 1.5px solid #b9c8d8;
      color: $ink-soft;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.03em;
      line-height: 1.35;
      text-align: center;
    }

    td {
      font-size: 12px;
    }

    tbody tr:nth-child(even) td {
      background: #fafcfe;
    }

    // Заголовок раздела: подпись на всю ширину, без «зебры» и сумм
    tbody tr.doc__items-heading td {
      background: #eef4fa;
      border-top: 1px solid #b9c8d8;
      color: $ink;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.01em;
      text-align: left;
    }
  }

  &__empty {
    text-align: center;
    color: $faint;
  }

  // Итоги: компактный блок справа, «Всего к оплате» — выделенной плашкой
  &__totals {
    width: 330px;
    max-width: 100%;
    margin: 10px 0 0 auto;
    padding-top: 7px;
    border-top: 1px solid $line-soft;

    &-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 20px;
      padding: 2px 0;
      color: $ink-soft;
      font-size: 12.5px;

      &--grand {
        align-items: center;
        margin-top: 6px;
        padding: 8px 11px;
        border: 1px solid #b9e4f5;
        border-radius: 8px;
        background: #e6f7fd;
        color: #0b3a4d;
        font-size: 15px;
        font-weight: 700;

        .doc__totals-val {
          color: inherit;
        }
      }
    }

    &-val {
      color: $ink;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
  }

  &__vat-note {
    margin: 4px 0 0;
    color: $muted;
    font-size: 10.5px;
  }

  // Сумма прописью — обычной строкой, без плашки
  &__words {
    margin: 10px 0 0;
    color: $ink;
    font-size: 12px;
    line-height: 1.5;
  }

  &__words-label {
    color: $muted;
    font-weight: 700;
  }

  // Назначение платежа — инфо-блок с акцентной полосой слева
  &__note {
    margin-top: 8px;
    padding: 7px 11px;
    border: 1px solid $line-soft;
    border-left: 3px solid $accent;
    border-radius: 8px;
    background: $panel;
  }

  &__note-label {
    margin-bottom: 2px;
    color: $muted;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }

  &__note-text {
    color: $ink;
    font-size: 12px;
    line-height: 1.5;
  }

  // Подвал: подпись и срок действия слева, QR для оплаты справа
  &__footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-top: 16px;
  }

  &__sign-col {
    flex: 1 1 auto;
    min-width: 0;
  }

  &__sign {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: 10px;
    font-size: 12.5px;

    &-post {
      flex: 0 0 auto;
      white-space: nowrap;
    }

    &-line {
      position: relative;
      flex: 1 1 auto;
      min-width: 80px;
      border-bottom: 1px dashed #98a5b6;
      margin-bottom: 3px;
    }

    &-name {
      flex: 0 0 auto;
      white-space: nowrap;
    }

    // Подпись: «стоит» на пунктирной линии по центру.
    // multiply убирает белый фон PNG (как будто чернила на бумаге);
    // печать такого же типа — см. &-stamp ниже.
    &-image {
      position: absolute;
      left: 50%;
      bottom: 1px;
      transform: translateX(-50%);
      display: block;
      height: 11mm;
      width: auto;
      max-width: none;
      mix-blend-mode: multiply;
      pointer-events: none;
      user-select: none;
    }

    // Печать: круг поверх правой части линии и ФИО.
    // Смещения подобраны так, чтобы не выходить за пределы футера
    // (высота печати ≈ ширине: 937×960 px).
    &-stamp {
      position: absolute;
      right: 6mm;
      bottom: -12mm;
      z-index: 2;
      display: block;
      width: 38mm;
      height: auto;
      opacity: 0.92;
      mix-blend-mode: multiply;
      pointer-events: none;
      user-select: none;
    }
  }

  &__valid {
    margin: 10px 0 0;
    color: $muted;
    font-size: 10.5px;
  }

  // QR по ГОСТ Р 56042-2014 (СТ QR) для оплаты в приложении банка
  &__qr {
    flex: 0 0 auto;
    width: 34mm;
    padding: 6px 6px 5px;
    border: 1px solid $line-soft;
    border-radius: 10px;
    background: #ffffff;
    text-align: center;

    &-code {
      width: 28mm;
      height: 28mm;
      margin: 0 auto;

      // SVG из v-html не получает scoped-атрибут — пробиваем через :deep
      :deep(svg) {
        display: block;
        width: 100%;
        height: 100%;
      }
    }

    &-caption {
      margin-top: 4px;
      color: $muted;
      font-size: 8px;
      line-height: 1.3;
    }

    &-title {
      display: block;
      margin-bottom: 1px;
      color: $ink;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
  }
}

.col-num { width: 54px; text-align: center; white-space: nowrap; }
.col-unit { width: 68px; text-align: center; }
.col-qty { width: 80px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.col-price { width: 104px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.col-sum { width: 118px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }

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

  // Печатный лист = лист превью: ширина A4 и те же поля 16/12/14 мм.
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
    padding: 14mm 12mm 12mm;
    border-radius: 0;
    box-shadow: none;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
    // Печатаем фоны (полоса-акцент, шапка таблицы, плашка итога, водяной знак) —
    // свойство наследуется всеми потомками листа.
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;

    &::before {
      border-radius: 0;
    }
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

  .doc__head,
  .doc__card,
  .doc__note,
  .doc__words,
  .doc__totals,
  .doc__basis,
  .doc__footer {
    break-inside: avoid;
    page-break-inside: avoid;
  }
}
</style>
