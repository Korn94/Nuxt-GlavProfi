// app/composables/useFinanceAccess.ts
/**
 * 💰 Composable для проверки доступа к финансам на клиенте.
 *
 * ⚠️ Это ТОЛЬКО UX: вся защита — на сервере (server/utils/financeAccess.ts,
 * financeGuard в server/middleware/auth.ts и санитайзер ответов
 * server/utils/financeGuard.ts). Клиент лишь не рисует блоки, которые сервер
 * всё равно не отдаст.
 *
 * Правило: финансы компании видят только роли из `FINANCE_ROLES`
 * (admin/manager). Матрица прав страниц на это не влияет.
 *
 * Исключение по продукту: «Подневка» (daily-work) — прораб видит ставки
 * и суммы, поэтому там этот composable не используется.
 *
 * Использование:
 *   const { canViewFinance, canViewObjectFinance } = useFinanceAccess()
 *   <div v-if="canViewFinance">Баланс…</div>
 */
import { computed } from 'vue'
import { useAuthStore } from 'stores/auth'
import { isFinanceRole } from 'shared/constants/finance'

export function useFinanceAccess() {
  const authStore = useAuthStore()

  /**
   * Видит ли пользователь финансы компании (все объекты, сметы, балансы,
   * чужие суммы). Определяется ролью из authStore (её уже загрузил auth-мидлварь).
   */
  const canViewFinance = computed(() => isFinanceRole(authStore.user?.role))

  /**
   * Видны ли финансы конкретного объекта.
   * Сейчас совпадает с `canViewFinance`; задел под точечные гранты прорабу —
   * когда они появятся, сюда добавится проверка списка разрешённых объектов.
   */
  function canViewObjectFinance(_objectId?: number | null): boolean {
    return canViewFinance.value
  }

  return {
    canViewFinance,
    canViewObjectFinance
  }
}
