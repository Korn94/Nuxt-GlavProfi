// shared/constants/visitorEvents.ts
/**
 * События аналитики посетителей сайта.
 * Единый источник истины для сервера (валидация, расчёт конверсий) и клиента
 * (подписи, фильтры, бейджи).
 *
 * Термины:
 * - заявка (lead)         — отправка формы (form_submit), пишется сервером в /api/send-message;
 * - обращение (conversion) — контактное действие: звонок, мессенджер, email, заявка;
 * - вовлечение (engagement) — форма открыта / CTA нажат, но заявки нет;
 * - показ (impression)    — форма попала в кадр. Действием пользователя НЕ является:
 *   в вовлечение не входит, «отказ» не снимает, в ленте событий помечается отдельно.
 *
 * Цепочка вовлечения: cta_click → form_open → form_submit.
 * meta у cta_click: { cta: 'Раздел — кнопка', target: 'подпись формы (= source)', href? },
 * где target совпадает с meta.source у form_open и source в /api/send-message.
 *
 * Микро-события формы:
 * form_view (показ/impression — форма пробыла в кадре достаточно долго) →
 * form_focus (фокус в поле) → form_typing (первый ввод) — детализация «застревания»
 * между form_open и form_submit. form_view в воронке используется как база «показ»,
 * но событием-действием не считается.
 *
 * Аналитика полей формы (без значений!):
 * form_field_focus — фокус на конкретном поле (meta: source, field);
 * form_field_error — ошибка валидации поля (meta: source, field, reason).
 * Имя поля — только name/id/подпись, значения пользователя не собираются.
 *
 * Диагностика UX (группа 'ux'):
 * rage_click — серия частых кликов в одну точку/элемент (meta: target, count);
 * dead_click — «мёртвый» клик: не по интерактивному элементу и без реакции страницы
 * (meta: target, tag). Это НЕ действие пользователя: в вовлечение не входит,
 * «отказ» не снимает и в счётчик действий eventsCount не попадает.
 */

export const VISITOR_EVENT_TYPES = [
  'click_phone',
  'copy_phone',
  'click_messenger',
  'click_email',
  'form_open',
  'form_submit',
  'cta_click',
  'form_view',
  'form_focus',
  'form_typing',
  'form_field_focus',
  'form_field_error',
  'rage_click',
  'dead_click'
] as const

export type VisitorEventType = (typeof VISITOR_EVENT_TYPES)[number]

/** События, которые считаются обращением (конверсией визита) */
export const CONVERSION_EVENT_TYPES: readonly VisitorEventType[] = [
  'click_phone',
  'copy_phone',
  'click_messenger',
  'click_email',
  'form_submit'
]

/**
 * События-вовлечения: пользователь что-то СДЕЛАЛ, но обращения/заявки нет.
 * form_view сюда не входит: показ формы в кадре действием не является (см. IMPRESSION_EVENT_TYPES).
 */
export const ENGAGEMENT_EVENT_TYPES: readonly VisitorEventType[] = [
  'form_open',
  'cta_click',
  'form_focus',
  'form_typing'
]

/** Заявка: форма успешно отправлена (фиксируется сервером) */
export const LEAD_EVENT_TYPE: VisitorEventType = 'form_submit'

/** Форма открыта / пользователь начал с ней взаимодействовать */
export const FORM_OPEN_EVENT_TYPE: VisitorEventType = 'form_open'

/** Клик по CTA-кнопке: вовлечение до открытия формы */
export const CTA_CLICK_EVENT_TYPE: VisitorEventType = 'cta_click'

/** Форма попала в поле зрения пользователя (встроенные формы, Intersection Observer) */
export const FORM_VIEW_EVENT_TYPE: VisitorEventType = 'form_view'

/** Первый фокус на поле формы */
export const FORM_FOCUS_EVENT_TYPE: VisitorEventType = 'form_focus'

/** Первый ввод в поле формы */
export const FORM_TYPING_EVENT_TYPE: VisitorEventType = 'form_typing'

/** Фокус на конкретном поле формы (meta: source, field) */
export const FORM_FIELD_FOCUS_EVENT_TYPE: VisitorEventType = 'form_field_focus'

/** Ошибка валидации поля формы (meta: source, field, reason) */
export const FORM_FIELD_ERROR_EVENT_TYPE: VisitorEventType = 'form_field_error'

/** «Ярость»: серия частых кликов в одну точку/элемент */
export const RAGE_CLICK_EVENT_TYPE: VisitorEventType = 'rage_click'

/** «Мёртвый» клик: не по интерактивному элементу и без реакции страницы */
export const DEAD_CLICK_EVENT_TYPE: VisitorEventType = 'dead_click'

/** Микро-события формы: детализация воронки между form_open и form_submit */
export const FORM_MICRO_EVENT_TYPES: readonly VisitorEventType[] = [
  'form_view',
  'form_focus',
  'form_typing',
  'form_field_focus',
  'form_field_error'
]

/** События полей формы (имена полей, без значений пользователя) */
export const FORM_FIELD_EVENT_TYPES: readonly VisitorEventType[] = [
  'form_field_focus',
  'form_field_error'
]

/**
 * Показы (impressions): форма попала в кадр. Это метрика, а не действие пользователя:
 * не считается вовлечением, не снимает «отказ» и в ленте событий идёт отдельной группой.
 */
export const IMPRESSION_EVENT_TYPES: readonly VisitorEventType[] = [
  'form_view'
]

/**
 * Диагностика UX (rage/dead clicks). Не является действием пользователя:
 * в вовлечение не входит, «отказ» не снимает, в eventsCount не считается.
 */
export const UX_EVENT_TYPES: readonly VisitorEventType[] = [
  'rage_click',
  'dead_click'
]

/**
 * НЕ-действия: показы (impressions) и диагностика UX.
 * Такие события не увеличивают eventsCount визита и не снимают признак «отказ».
 */
export const NON_ACTION_EVENT_TYPES: readonly VisitorEventType[] = [
  ...IMPRESSION_EVENT_TYPES,
  ...UX_EVENT_TYPES
]

export const VISITOR_EVENT_LABELS: Record<VisitorEventType, string> = {
  click_phone: 'Клик по телефону',
  copy_phone: 'Копирование телефона',
  click_messenger: 'Мессенджер',
  click_email: 'Email',
  form_open: 'Открытие формы',
  form_submit: 'Отправка формы',
  cta_click: 'Клик по CTA',
  form_view: 'Показ формы',
  form_focus: 'Фокус на поле',
  form_typing: 'Ввод в форму',
  form_field_focus: 'Фокус на поле формы',
  form_field_error: 'Ошибка поля формы',
  rage_click: 'Серия кликов (rage)',
  dead_click: 'Мёртвый клик'
}

/** Группы событий для фильтров в интерфейсе аналитики */
export type VisitorEventGroup = 'lead' | 'conversion' | 'engagement' | 'impression' | 'ux'

export function isVisitorEventType(value: string): value is VisitorEventType {
  return (VISITOR_EVENT_TYPES as readonly string[]).includes(value)
}

export function isConversionEvent(type: string): boolean {
  return (CONVERSION_EVENT_TYPES as readonly string[]).includes(type)
}

export function isLeadEvent(type: string): boolean {
  return type === LEAD_EVENT_TYPE
}

/** Микро-событие формы (показ/фокус/ввод/поля) */
export function isFormMicroEvent(type: string): boolean {
  return (FORM_MICRO_EVENT_TYPES as readonly string[]).includes(type)
}

/** Событие поля формы (form_field_focus / form_field_error) */
export function isFormFieldEvent(type: string): boolean {
  return (FORM_FIELD_EVENT_TYPES as readonly string[]).includes(type)
}

/** Показ (impression): форма попала в кадр — действие пользователя не подразумевается */
export function isImpressionEvent(type: string): boolean {
  return (IMPRESSION_EVENT_TYPES as readonly string[]).includes(type)
}

/** Диагностика UX (rage/dead clicks) — не действие пользователя */
export function isUxEvent(type: string): boolean {
  return (UX_EVENT_TYPES as readonly string[]).includes(type)
}

/** Не-действие: показ формы или UX-диагностика (не влияет на eventsCount и «отказ») */
export function isNonActionEvent(type: string): boolean {
  return (NON_ACTION_EVENT_TYPES as readonly string[]).includes(type)
}

export function eventGroupOf(type: string): VisitorEventGroup {
  if (isLeadEvent(type)) return 'lead'
  if (isConversionEvent(type)) return 'conversion'
  if (isUxEvent(type)) return 'ux'
  return isImpressionEvent(type) ? 'impression' : 'engagement'
}

export function visitorEventLabel(type: string): string {
  return isVisitorEventType(type) ? VISITOR_EVENT_LABELS[type] : type
}
