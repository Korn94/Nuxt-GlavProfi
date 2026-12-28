// composables/useCopyFeedback.ts
import { useNotifications } from '~/composables/useNotifications'
import { copyToClipboard } from '~/utils/clipboard'

/**
 * Копирование в буфер обмена с уведомлением (тост).
 *
 * Единая точка для публичных страниц: раньше в шапке копирование номера
 * телефона вообще не показывало уведомление, а в футере — показывало.
 * Теперь оба места (и любые новые) работают одинаково:
 *   ✅ успех  → notifications.success(message, 'Готово')
 *   ❌ ошибка → notifications.error('Не удалось скопировать', 'Ошибка')
 *
 * `copyToClipboard` SSR-безопасен и сам умеет фолбэк (<textarea> +
 * execCommand), поэтому проверять клиент здесь не нужно.
 */
export function useCopyFeedback() {
  const notifications = useNotifications()

  async function copy(
    text: string,
    successMessage = 'Скопировано',
    successTitle = 'Готово',
  ): Promise<boolean> {
    const ok = await copyToClipboard(text)

    if (ok) {
      notifications.success(successMessage, successTitle)
    } else {
      notifications.error('Не удалось скопировать', 'Ошибка')
    }

    return ok
  }

  return { copy }
}
