// app/composables/usePartnerPhoneCheck.ts
/**
 * Проверка телефона клиента по базе лидов партнёрской программы
 * (POST /api/partner/check-phone — отвечает только фактом наличия).
 *
 * Общая логика для двух страниц кабинета партнёра:
 *  - «Проверить клиента» (checkPhone/index.vue) — проверка по кнопке;
 *  - «Передать клиента» (newLead/index.vue) — авто-проверка при вводе
 *    полного номера (с debounce на стороне компонента).
 *
 * Состояние локальное (создаётся на каждый вызов): у каждой страницы свой номер.
 * Запоздавшие ответы гасятся счётчиком запросов — быстрый ввод не «мигает»
 * результатом от предыдущего номера.
 */
import { ref, readonly } from 'vue'
import { useApi } from '~/composables/useApi'
import { isCompleteRuPhone } from 'shared/utils/phone'

export type PartnerPhoneStatus = 'idle' | 'checking' | 'free' | 'found' | 'error'

export function usePartnerPhoneCheck() {
  const api = useApi()

  const status = ref<PartnerPhoneStatus>('idle')
  const errorMessage = ref('')

  // Номер запроса: ответ с другим seq — уже устарел, его игнорируем
  let requestSeq = 0

  /** Сбросить результат (например, при изменении номера в поле ввода) */
  function reset(): void {
    requestSeq += 1
    status.value = 'idle'
    errorMessage.value = ''
  }

  /**
   * Проверить номер. Неполный номер не отправляем — сразу сбрасываем состояние.
   * @returns итоговый статус после проверки
   */
  async function check(phone: string): Promise<PartnerPhoneStatus> {
    if (!isCompleteRuPhone(phone)) {
      reset()
      return status.value
    }

    const seq = ++requestSeq
    status.value = 'checking'
    errorMessage.value = ''

    try {
      const data = await api.post<{ found: boolean }>('/api/partner/check-phone', {
        phone: phone.trim(),
      })
      if (seq !== requestSeq) return status.value
      status.value = data.found ? 'found' : 'free'
    } catch (err) {
      if (seq !== requestSeq) return status.value
      const e = err as { data?: { statusMessage?: string }; message?: string }
      errorMessage.value =
        e?.data?.statusMessage || e?.message || 'Не удалось проверить номер. Попробуйте позже.'
      status.value = 'error'
    }

    return status.value
  }

  return {
    status: readonly(status),
    errorMessage: readonly(errorMessage),
    check,
    reset,
  }
}
