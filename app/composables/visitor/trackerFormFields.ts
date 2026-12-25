// app/composables/visitor/trackerFormFields.ts
/**
 * Аналитика полей форм: фокус на поле и ошибка валидации.
 *
 * Приватность: собираем ТОЛЬКО имя поля (name/id/placeholder/type) и причину
 * ошибки. Значения, введённые пользователем, не читаются и не отправляются.
 *
 * Фокус дедуплицируется в рамках страницы (source + field); ошибки уходят как есть
 * (лимиты — на сервере). События попадают в site_visitor_events (form_field_focus /
 * form_field_error) и используются для «поля отвала» и проблемных полей.
 */

import { queueFieldEvent } from './uxQueue'
import { classifyFieldError } from './uxDetect'

/** Уже отправленные фокусы в рамках просмотра страницы: `${path}|${source}|${field}` */
const sentFocusOnPage = new Set<string>()

/** Типы input, для которых фокус не считается работой с полем формы */
const NON_TEXT_INPUTS = new Set([
  'hidden', 'submit', 'button', 'reset', 'checkbox', 'radio', 'file', 'image', 'range', 'color'
])

function currentPath(): string {
  if (typeof window === 'undefined') return '/'
  return window.location.pathname || '/'
}

/** Поле ввода, с которым реально работает пользователь */
export function isTrackableField(target: EventTarget | null): target is Element {
  if (!(target instanceof Element)) return false
  const tag = target.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag !== 'INPUT') return false
  const type = ((target as HTMLInputElement).type || 'text').toLowerCase()
  return !NON_TEXT_INPUTS.has(type)
}

/** Имя поля: name → id → placeholder → type (само значение не читается) */
export function fieldNameOf(el: Element): string {
  const raw =
    el.getAttribute('name') ||
    el.getAttribute('id') ||
    el.getAttribute('placeholder') ||
    el.getAttribute('type') ||
    'field'
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 40) || 'field'
}

/** Фокус на поле (вызывается из bindFormMicro на focusin формы) */
export function trackFormFieldFocus(source: string, target: EventTarget | null): void {
  if (typeof window === 'undefined') return
  if (!isTrackableField(target)) return
  const label = (source || '').trim() || 'Форма на сайте'
  const field = fieldNameOf(target)
  const key = `${currentPath()}|${label}|${field}`
  if (sentFocusOnPage.has(key)) return
  sentFocusOnPage.add(key)
  queueFieldEvent(currentPath(), { type: 'focus', source: label, field })
}

/**
 * Ошибка валидации поля. Вызывается:
 * - автоматически на нативном событии `invalid` (required/pattern/type);
 * - вручную из форм с собственной валидацией: trackFormFieldError(source, field, reason).
 *
 * @param reason 'empty' | 'phone' | 'email' | 'other' (по умолчанию 'other')
 */
export function trackFormFieldError(source: string, field: string, reason?: string): void {
  if (typeof window === 'undefined') return
  const label = (source || '').trim() || 'Форма на сайте'
  const cleanField = String(field || '').trim().slice(0, 40) || 'field'
  const allowed = reason === 'empty' || reason === 'phone' || reason === 'email' ? reason : 'other'
  queueFieldEvent(currentPath(), { type: 'error', source: label, field: cleanField, reason: allowed })
}

/** Нативное событие invalid: определить поле и причину (без значения) */
export function handleNativeInvalid(source: string, target: EventTarget | null): void {
  if (!isTrackableField(target)) return
  const input = target as HTMLInputElement
  const reason = classifyFieldError({
    type: input.getAttribute('type'),
    name: input.getAttribute('name') || input.getAttribute('id'),
    valueMissing: Boolean(input.validity?.valueMissing)
  })
  trackFormFieldError(source, fieldNameOf(target), reason)
}
