// shared/utils/invoiceQr.ts
/**
 * 📱 QR-код для оплаты счёта по ГОСТ Р 56042-2014 (СТ QR).
 *
 * Формирует строку вида:
 *   ST00012|Name=…|PersonalAcc=…|BankName=…|BIC=…|CorrespAccount=…|PayeeINN=…|KPP=…|PayerINN=…|Sum=…|Purpose=…
 *
 * Её понимают приложения банков (Сбербанк, Т-Банк, Альфа-Банк и др.):
 * клиент сканирует QR и получает готовое платёжное поручение
 * с реквизитами, суммой и назначением платежа.
 *
 * Важно по стандарту (ГОСТ Р 56042-2014, СТ QR):
 * - `Sum` — сумма платежа **в копейках**, целым числом без разделителя
 *   (285 649,80 ₽ → `Sum=28564980`). Если записать рубли с точкой
 *   (`Sum=285649.80`), приложение банка прочитает это как копейки
 *   и покажет 2 856,50 ₽ — сумма «обрезается» в 100 раз;
 * - `Purpose` — назначение платежа, не длиннее 210 знаков. Для счетов
 *   без НДС в конец дописывается «, без НДС», чтобы пометка не терялась
 *   в платёжном поручении.
 *
 * Если обязательных реквизитов не хватает (например, не заполнен расчётный
 * счёт), функция возвращает null — QR не печатается.
 */
import type { InvoiceDTO } from 'shared/types/invoices'
import { formatDateRu } from 'shared/utils/invoiceFormat'

/** Максимальная длина назначения платежа в СТ QR (ограничение стандарта) */
const MAX_PURPOSE_LENGTH = 210

/** Максимальная длина поля Sum в СТ QR (знаков, вместе с копейками) */
const MAX_SUM_LENGTH = 18

/** Пометка в назначении платежа для счетов без НДС */
const NO_VAT_SUFFIX = ', без НДС'

/** Оставляем только цифры (счета, БИК, ИНН, КПП) */
function digitsOnly(value: string | null | undefined): string {
  return String(value ?? '').replace(/\D+/g, '')
}

/**
 * Чистим значение для строки СТ QR: разделитель полей `|` недопустим,
 * переводы строк и управляющие символы ломают разбор в приложении банка.
 */
function cleanValue(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/[|\r\n\t]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Сумма для поля Sum: по ГОСТ Р 56042-2014 — целое число копеек
 * без разделителя (285 649,80 ₽ → «28564980»).
 */
function formatQrSum(value: number | string | null | undefined): string {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return ''
  const kopecks = Math.round(num * 100)
  if (kopecks <= 0) return ''
  const text = String(kopecks)
  return text.length <= MAX_SUM_LENGTH ? text : ''
}

/** В тексте уже упомянут НДС — пометку «без НДС» не дописываем */
function mentionsVat(text: string): boolean {
  return /ндс/i.test(text)
}

/**
 * Назначение платежа для Purpose: лимит 210 знаков, для счетов без НДС
 * в конец дописывается «, без НДС». Лимит применяется к основной части,
 * чтобы пометка про НДС не обрезалась.
 */
function formatQrPurpose(base: string, vatEnabled: boolean): string {
  const suffix = vatEnabled || mentionsVat(base) ? '' : NO_VAT_SUFFIX
  if (!suffix) return base.slice(0, MAX_PURPOSE_LENGTH)

  const maxBase = MAX_PURPOSE_LENGTH - suffix.length
  const head = base
    .slice(0, maxBase)
    .replace(/[\s.,;:!?-]+$/u, '')
  return `${head}${suffix}`
}

/**
 * Строка СТ QR для счёта или null, если обязательных реквизитов недостаточно.
 *
 * @example
 *   ST00012|Name=ИП Главацкий П.Е.|PersonalAcc=40802810653000018724|BankName=…|BIC=045402601|…|Sum=28564980|Purpose=…, без НДС
 */
export function buildInvoicePaymentQr(invoice: InvoiceDTO): string | null {
  const name = cleanValue(invoice.sellerName || invoice.sellerFullName)
  const bankName = cleanValue(invoice.bankName)
  const account = digitsOnly(invoice.bankAccount)
  const bik = digitsOnly(invoice.bankBik)
  const corrAccount = digitsOnly(invoice.bankCorrAccount)

  if (
    !name
    || !bankName
    || account.length !== 20
    || bik.length !== 9
    || corrAccount.length !== 20
  ) {
    return null
  }

  const parts = [
    'ST00012',
    `Name=${name}`,
    `PersonalAcc=${account}`,
    `BankName=${bankName}`,
    `BIC=${bik}`,
    `CorrespAccount=${corrAccount}`,
  ]

  const payeeInn = digitsOnly(invoice.sellerInn)
  if (payeeInn) parts.push(`PayeeINN=${payeeInn}`)

  const kpp = digitsOnly(invoice.sellerKpp)
  if (kpp) parts.push(`KPP=${kpp}`)

  const payerInn = digitsOnly(invoice.buyerInn)
  if (payerInn) parts.push(`PayerINN=${payerInn}`)

  const sum = formatQrSum(invoice.total)
  if (sum) parts.push(`Sum=${sum}`)

  const purposeSource = (invoice.paymentPurpose || '').trim()
    || `Оплата по счёту № ${invoice.number} от ${formatDateRu(invoice.invoiceDate)}`
  const purpose = formatQrPurpose(cleanValue(purposeSource), Boolean(invoice.vatEnabled))
  if (purpose) parts.push(`Purpose=${purpose}`)

  return parts.join('|')
}
