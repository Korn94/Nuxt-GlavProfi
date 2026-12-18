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
 * Если обязательных реквизитов не хватает (например, не заполнен расчётный
 * счёт у банка «Точка»), функция возвращает null — QR не печатается.
 */
import type { InvoiceDTO } from 'shared/types/invoices'
import { formatDateRu } from 'shared/utils/invoiceFormat'

/** Максимальная длина назначения платежа в СТ QR (ограничение банков) */
const MAX_PURPOSE_LENGTH = 210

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

/** Сумма для поля Sum: «12345.67» (разделитель — точка, всегда 2 знака) */
function formatQrSum(value: number | string | null | undefined): string {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return ''
  return (Math.round((num + Number.EPSILON) * 100) / 100).toFixed(2)
}

/**
 * Строка СТ QR для счёта или null, если обязательных реквизитов недостаточно.
 *
 * @example
 *   ST00012|Name=ИП Главацкий П.Е.|PersonalAcc=40802810653000018724|BankName=…|BIC=045402601|…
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
  const purpose = cleanValue(purposeSource).slice(0, MAX_PURPOSE_LENGTH)
  if (purpose) parts.push(`Purpose=${purpose}`)

  return parts.join('|')
}
