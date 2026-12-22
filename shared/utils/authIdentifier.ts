// shared/utils/authIdentifier.ts
/**
 * Разбор идентификатора для входа (логин ИЛИ номер телефона) и правила
 * логина/пароля при самостоятельной регистрации партнёра.
 *
 * Модуль чистый (без БД и DOM), поэтому используется и на сервере
 * (login.post.ts, partner/register.post.ts), и на клиенте (форма регистрации),
 * и покрыт unit-тестами (tests/auth-identifier.test.ts).
 *
 * Правила:
 * - `parseLoginIdentifier(raw)` возвращает исходную строку (trim) как логин
 *   и, если строка — полностью набранный РФ-номер, его канонический вид
 *   `7XXXXXXXXXX` (см. shared/utils/phone.ts).
 * - `isValidPartnerLogin(login)` — требования к логину при самостоятельной
 *   регистрации: 3–50 символов, только латиница/цифры/`. _ -`, минимум одна
 *   буква (чтобы логин нельзя было спутать с номером телефона).
 */
import { isCompleteRuPhone, normalizeRuPhone } from './phone'

/** Ограничения логина при самостоятельной регистрации партнёра */
export const PARTNER_LOGIN_MIN_LENGTH = 3
export const PARTNER_LOGIN_MAX_LENGTH = 50
export const PARTNER_PASSWORD_MIN_LENGTH = 6
/** bcrypt не учитывает байты после 72-го — длиннее принимать нет смысла */
export const PARTNER_PASSWORD_MAX_LENGTH = 72

const LOGIN_ALLOWED_RE = /^[a-zA-Z0-9._-]+$/
const LOGIN_HAS_LETTER_RE = /[a-zA-Z]/

export interface ParsedLoginIdentifier {
  /** Строка как её ввёл пользователь (trim) — для точного поиска по users.login */
  login: string
  /** Канонический РФ-номер (7XXXXXXXXXX), если введён полный телефон, иначе null */
  phone: string | null
}

export function parseLoginIdentifier(raw: unknown): ParsedLoginIdentifier {
  const login = String(raw ?? '').trim()

  if (!login) return { login: '', phone: null }

  const phone = isCompleteRuPhone(login) ? normalizeRuPhone(login) : ''

  return { login, phone: phone || null }
}

export function isValidPartnerLogin(login: unknown): boolean {
  const value = String(login ?? '').trim()

  if (value.length < PARTNER_LOGIN_MIN_LENGTH || value.length > PARTNER_LOGIN_MAX_LENGTH) {
    return false
  }

  return LOGIN_ALLOWED_RE.test(value) && LOGIN_HAS_LETTER_RE.test(value)
}

/** Человекочитаемая причина, почему логин не подходит (для 400-ответа и формы) */
export function describePartnerLoginProblem(login: unknown): string | null {
  const value = String(login ?? '').trim()

  if (value.length < PARTNER_LOGIN_MIN_LENGTH) {
    return `Логин должен быть не короче ${PARTNER_LOGIN_MIN_LENGTH} символов`
  }
  if (value.length > PARTNER_LOGIN_MAX_LENGTH) {
    return `Логин должен быть не длиннее ${PARTNER_LOGIN_MAX_LENGTH} символов`
  }
  if (!LOGIN_ALLOWED_RE.test(value)) {
    return 'Логин может содержать только латинские буквы, цифры, точку, дефис и подчёркивание'
  }
  if (!LOGIN_HAS_LETTER_RE.test(value)) {
    return 'Логин должен содержать хотя бы одну букву'
  }
  return null
}
