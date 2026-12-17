// shared/constants/sellers.ts
/**
 * 🏢 Справочник поставщиков и их банковских счетов для счетов на оплату.
 *
 * Используется:
 * - `server/services/invoices/service.ts` — снимок реквизитов в счёте (поля seller* и bank*);
 * - компоненты `app/components/pages/Cabinet/Invoices/` — выбор «от кого» и «какой банк».
 *
 * ⚠️ Данные синхронизированы с публичными страницами реквизитов
 * (`app/components/pages/public/requisites/ip.vue` — ИП,
 * `app/components/pages/public/requisites/index.vue` — ООО).
 * При изменении реквизитов обновлять И там, И здесь.
 *
 * Старые счета хранят снимок реквизитов у себя, поэтому их правка здесь не меняет.
 */

export interface SellerBankAccount {
  /** Стабильный ключ счёта (пишется в invoices.bankKey) */
  key: string
  /** Короткая подпись для селектора («Сбербанк», «Точка») */
  label: string
  /** Наименование банка как печатать в счёте */
  bankName: string
  bik: string
  /** Расчётный счёт получателя */
  account: string
  /** Корреспондентский счёт */
  corrAccount: string
}

export interface SellerProfile {
  /** Стабильный ключ юрлица (пишется в invoices.sellerKey) */
  key: string
  /** Короткое наименование (для списков и селектора) */
  shortName: string
  /** Полное наименование (в счёте — «Поставщик/Получатель») */
  fullName: string
  inn: string
  /** КПП отсутствует у ИП */
  kpp: string | null
  /** ОГРН (ЮЛ) или ОГРНИП (ИП) */
  ogrn: string
  /** Подпись для поля «ОГРН/ОГРНИП» в печатной форме */
  ogrnLabel: 'ОГРН' | 'ОГРНИП'
  address: string
  /** Должность подписанта («Индивидуальный предприниматель», «Генеральный директор») */
  signaturePost: string
  /** ФИО подписанта кратко («Главацкий П.Е.») */
  signatureName: string
  /** ФИО подписанта полностью */
  signatoryFullName: string
  banks: SellerBankAccount[]
}

/**
 * Банковские реквизиты «Точка» (общие для ИП и ООО).
 * ⚠️ Расчётный счёт (`account`) в «Точке» нужно вписать вручную,
 * как только он станет известен — до этого поле пустое (в форме счёта
 * его можно ввести вручную, значение попадёт в снимок счёта).
 */
const TOCHKA_BANK_DEFAULTS = {
  key: 'tochka',
  label: 'Точка',
  bankName: 'ООО «Банк Точка»',
  bik: '044525104',
  corrAccount: '30101810745374525104',
} as const

export const SELLERS: SellerProfile[] = [
  {
    key: 'ip',
    shortName: 'ИП Главацкий П.Е.',
    fullName: 'Индивидуальный предприниматель Главацкий Павел Евгеньевич',
    inn: '622907683792',
    kpp: null,
    ogrn: '321623400019751',
    ogrnLabel: 'ОГРНИП',
    address: '391480, Рязанская обл., Путятинский р-н, п. Агрокультура, ул. Сасыкинская, д. 8',
    signaturePost: 'Индивидуальный предприниматель',
    signatureName: 'Главацкий П.Е.',
    signatoryFullName: 'Главацкий Павел Евгеньевич',
    banks: [
      {
        key: 'sber',
        label: 'Сбербанк',
        bankName: 'Орловское отделение №8595 ПАО Сбербанк',
        bik: '045402601',
        account: '40802810653000018724',
        corrAccount: '30101810300000000601',
      },
      {
        ...TOCHKA_BANK_DEFAULTS,
        // TODO: вписать расчётный счёт ИП в «Точке»
        account: '',
      },
    ],
  },
  {
    key: 'ooo',
    shortName: 'ООО «ГЛАВПРОФИ»',
    fullName: 'Общество с ограниченной ответственностью «ГЛАВПРОФИ»',
    inn: '6200023528',
    kpp: '620001001',
    ogrn: '1266200003167',
    ogrnLabel: 'ОГРН',
    address: '390011, г. Рязань, ул. Пугачева, д. 10, кв. 466',
    signaturePost: 'Генеральный директор',
    signatureName: 'Главацкий П.Е.',
    signatoryFullName: 'Главацкий Павел Евгеньевич',
    banks: [
      {
        key: 'sber',
        label: 'Сбербанк',
        bankName: 'Рязанское отделение № 8606 ПАО Сбербанк',
        bik: '046126614',
        account: '40702810753710001908',
        corrAccount: '30101810500000000614',
      },
      {
        ...TOCHKA_BANK_DEFAULTS,
        // TODO: вписать расчётный счёт ООО в «Точке»
        account: '',
      },
    ],
  },
]

export const DEFAULT_SELLER_KEY = 'ip'
export const DEFAULT_BANK_KEY = 'sber'

export function getSellerProfile(sellerKey: string | null | undefined): SellerProfile | undefined {
  return SELLERS.find(seller => seller.key === sellerKey)
}

export function getSellerBank(
  sellerKey: string | null | undefined,
  bankKey: string | null | undefined
): SellerBankAccount | undefined {
  const seller = getSellerProfile(sellerKey)
  if (!seller) return undefined
  return seller.banks.find(bank => bank.key === bankKey) ?? seller.banks[0]
}
