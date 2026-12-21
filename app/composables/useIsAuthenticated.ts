// app/composables/useIsAuthenticated.ts
/**
 * 🔐 Флаг «пользователь авторизован» для публичных страниц (шапка сайта).
 *
 * Единственный источник — `useCurrentUser()` → GET /api/me:
 * - «мягкая» проверка: эндпоинт никогда не отдаёт 401, гость получает
 *   `{ user: null }` — SSR публичных страниц не ломается;
 * - SSR-safe: useFetch пробрасывает cookie из запроса, ответ попадает в payload
 *   и гидратируется на клиенте — нет hydration mismatch и мигания кнопки;
 * - кэш по ключу `current-user`: вызовы в шапке и на прайс-странице
 *   (`usePriceStores`) дедуплицируются в один запрос;
 * - проверяет токен по-настоящему (подпись + наличие пользователя в БД),
 *   поэтому просроченная cookie не покажет кнопку кабинета.
 *
 * ⚠️ Почему НЕ authStore и НЕ useAuthCookie:
 * - authStore на публичных страницах не инициализируется (см.
 *   `app/middleware/auth.global.ts`), а `init()` при ошибке уводит на /login;
 * - `useAuthCookie()` на SSR всегда false (→ мигание/CLS) и не проверяет
 *   валидность токена.
 *
 * Использование (один вызов на шапку, дальше — prop `isAuthenticated`):
 * ```ts
 * const isAuthenticated = useIsAuthenticated()
 * ```
 */
import { computed } from 'vue'
import { useCurrentUser } from '~/composables/useCurrentUser'

export function useIsAuthenticated() {
  const { data } = useCurrentUser()

  return computed(() => Boolean(data.value?.user))
}
