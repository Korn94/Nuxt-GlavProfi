// app/components/pages/public/partnerLanding/composables/usePartnerEndPopup.ts
/**
 * Автопопап в конце страницы: когда посетитель долистал лендинг /partner почти
 * до низа, открываем окно регистрации (ту же модалку, что и по кнопке
 * «Стать партнёром» — см. PartnerRegisterModal).
 *
 * Правила показа:
 * - один раз на вкладку (sessionStorage), чтобы окно не мешало при возврате;
 * - не раньше MIN_TIME_ON_PAGE мс после открытия страницы — пока страница
 *   грузится и восстанавливается скролл, окно не выскакивает;
 * - не показывается, если форму уже открывали кнопкой или кабинет уже создан.
 */
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { usePartnerRegistration } from '~/composables/usePartnerRegistration'

/** Ключ sessionStorage: окно уже показывали в этой вкладке */
const SHOWN_KEY = 'partner_end_popup_shown'
/** За сколько пикселей до конца страницы открывать окно */
const TRIGGER_OFFSET = 400
/** Минимальное время на странице (мс) до показа окна */
const MIN_TIME_ON_PAGE = 6000

export function usePartnerEndPopup() {
  const { isModalOpen, isSubmitted, openAuto } = usePartnerRegistration()

  let startedAt = 0
  let isDone = false
  let rafId: number | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  /** Уже показывали окно в этой вкладке? */
  function wasShown(): boolean {
    try {
      return sessionStorage.getItem(SHOWN_KEY) === '1'
    } catch {
      // sessionStorage недоступен (приватный режим и т.п.) — считаем, что не показывали
      return false
    }
  }

  function markShown(): void {
    try {
      sessionStorage.setItem(SHOWN_KEY, '1')
    } catch {
      /* sessionStorage недоступен — не критично, просто покажем окно ещё раз */
    }
  }

  /** Снимаем слушатели и таймеры: окно больше не понадобится */
  function stop(): void {
    isDone = true

    if (typeof window === 'undefined') return

    window.removeEventListener('scroll', handleScroll)
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    if (retryTimer !== null) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  function check(): void {
    if (isDone) return

    // Форму уже открыли кнопкой или кабинет создан — окно не нужно
    if (isModalOpen.value || isSubmitted.value) {
      stop()
      return
    }

    // Страница только открылась — проверим ещё раз, когда истечёт MIN_TIME_ON_PAGE
    const elapsed = Date.now() - startedAt
    if (elapsed < MIN_TIME_ON_PAGE) {
      if (retryTimer === null) {
        retryTimer = setTimeout(() => {
          retryTimer = null
          check()
        }, MIN_TIME_ON_PAGE - elapsed)
      }
      return
    }

    const distanceToBottom =
      document.documentElement.scrollHeight - (window.scrollY + window.innerHeight)

    if (distanceToBottom > TRIGGER_OFFSET) return

    markShown()
    stop()
    openAuto()
  }

  function handleScroll(): void {
    if (isDone || rafId !== null) return

    rafId = requestAnimationFrame(() => {
      rafId = null
      check()
    })
  }

  onMounted(() => {
    // Уже показывали в этой вкладке — даже не подписываемся на скролл
    if (wasShown()) {
      isDone = true
      return
    }

    startedAt = Date.now()
    window.addEventListener('scroll', handleScroll, { passive: true })
    check()
  })

  // Окно открыли другим путём (кнопка «Стать партнёром», CTA) — автопопап
  // больше не нужен: посетитель уже видел форму
  watch(isModalOpen, (open) => {
    if (!open) return
    markShown()
    stop()
  })

  onBeforeUnmount(stop)
}
