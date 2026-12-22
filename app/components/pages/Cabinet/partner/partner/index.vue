<!-- app/components/pages/Cabinet/partner/partner/index.vue -->
<template>
  <div class="pp">
    <header class="pp-head">
      <div>
        <h1 class="pp-head__title">Сделки</h1>
        <p class="pp-head__sub">Текущие сделки и партнёрское вознаграждение</p>
      </div>
      <div class="pp-head__actions">
        <NuxtLink to="/cabinet/partner/new-lead" class="pp-head__cta">
          <Icon name="mdi:account-plus-outline" size="15" />
          Передать клиента
        </NuxtLink>
        <NuxtLink to="/" class="pp-head__link">
          <Icon name="mdi:web" size="15" />
          На сайт
        </NuxtLink>
      </div>
    </header>

    <div v-if="isLoading" class="pp-state">
      <span class="pp-spinner" />
      <span>Загрузка...</span>
    </div>

    <template v-else>
      <section v-if="partner" class="pp-profile">
        <div class="pp-profile__avatar">{{ profileInitials }}</div>
        <div class="pp-profile__body">
          <h2 class="pp-profile__name">
            {{ partner.companyName || partner.contactPerson || 'Добро пожаловать!' }}
          </h2>
          <p v-if="partner.contactPerson && partner.companyName" class="pp-profile__sub">
            {{ partner.contactPerson }}
          </p>
          <div class="pp-profile__meta">
            <span v-if="partner.phone"><Icon name="mdi:phone" size="14" /> {{ partner.phone }}</span>
            <span v-if="partner.email"><Icon name="mdi:email" size="14" /> {{ partner.email }}</span>
          </div>
        </div>
      </section>

      <div v-if="showWelcome" class="pp-welcome">
        <Icon name="mdi:party-popper" size="18" />
        <span>Добро пожаловать! Кабинет партнёра создан — начните с первого клиента.</span>
        <button
          type="button"
          class="pp-welcome__close"
          aria-label="Закрыть"
          @click="showWelcome = false"
        >
          ×
        </button>
      </div>

      <section v-if="leads.length > 0" class="pp-leads">
        <div class="pp-leads__head">
          <h2 class="pp-leads__title">Мои сделки</h2>
          <span class="pp-leads__count">Всего сделок: {{ leads.length }}</span>
        </div>

        <div class="pp-lead-list">
          <LeadProcessCard v-for="lead in leads" :key="lead.id" :lead="lead" />
        </div>
      </section>

      <!-- Сделок ещё нет — вместо пассивной заглушки ведём к первому клиенту -->
      <PartnerOnboarding v-else />
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { navigateTo } from 'nuxt/app'
import { useAuthStore } from 'stores/auth'
import { useApi } from '~/composables/useApi'
import { PARTNER_WELCOME_STORAGE_KEY } from '~/composables/usePartnerRegistration'
import LeadProcessCard from '~/components/pages/Cabinet/partner/ui/LeadProcessCard.vue'
import PartnerOnboarding from '~/components/pages/Cabinet/partner/ui/PartnerOnboarding.vue'
import type { Partner, PartnerLead } from '~/types/partners'

const authStore = useAuthStore()
const api = useApi()

const isLoading = ref(true)
const partner = ref<Partner | null>(null)
const leads = ref<PartnerLead[]>([])
// Приветствие после регистрации: показывается один раз (флаг кладёт форма регистрации)
const showWelcome = ref(false)

/** Забрать одноразовый флаг «только что из регистрации» */
function consumePartnerWelcomeFlag(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (window.sessionStorage.getItem(PARTNER_WELCOME_STORAGE_KEY) !== '1') return false
    window.sessionStorage.removeItem(PARTNER_WELCOME_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

const profileInitials = computed(() => {
  const name = partner.value?.companyName || partner.value?.contactPerson || ''
  const parts = name.split(' ').filter(Boolean)
  if (!parts.length) return 'П'
  return parts.slice(0, 2).map((w) => w[0]).join('').toUpperCase()
})

onMounted(async () => {
  if (authStore.isChecking) {
    await authStore.init().catch(() => {})
  }

  if (authStore.user?.role !== 'partner') {
    await navigateTo('/cabinet')
    return
  }

  showWelcome.value = consumePartnerWelcomeFlag()

  try {
    const data = await api.get<{ partner: Partner | null; leads: PartnerLead[] }>('/api/partner/me')
    partner.value = data.partner
    leads.value = data.leads || []
  } catch (error) {
    console.error('Ошибка загрузки кабинета партнёра:', error)
  } finally {
    isLoading.value = false
  }
})
</script>

<style lang="scss" scoped>
// Цвета — только из токенов темы кабинета партнёра
// (app/assets/styles/partner-theme.scss): светлая = как было, тёмная = как в админке.
.pp {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.pp-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;

  &__title {
    margin: 0;
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--pc-ink);
  }

  &__sub {
    margin: 6px 0 0;
    font-size: 14px;
    color: var(--pc-muted);
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__cta {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 10px 16px;
    border-radius: 10px;
    background: var(--pc-btn-primary-bg);
    color: var(--pc-btn-primary-text);
    text-decoration: none;
    font-size: 13px;
    font-weight: 700;
    transition: transform 0.15s ease, opacity 0.15s ease;

    &:hover { transform: translateY(-1px); color: var(--pc-btn-primary-text); opacity: 0.92; }
  }

  &__link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 14px;
    border-radius: 10px;
    background: var(--pc-btn-secondary-bg);
    border: 1px solid var(--pc-btn-secondary-border);
    color: var(--pc-text-secondary);
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    transition: all 0.15s ease;

    &:hover { border-color: var(--pc-accent); color: var(--pc-ink); }
  }
}

.pp-state {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--pc-muted);
  font-size: 14px;
  padding: 32px 0;
}

.pp-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--pc-border);
  border-top-color: var(--pc-accent);
  border-radius: 50%;
  animation: pp-spin 0.8s linear infinite;
}

@keyframes pp-spin {
  to { transform: rotate(360deg); }
}

.pp-profile {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: 18px;
  padding: 20px 22px;
  box-shadow: var(--pc-shadow);

  &__avatar {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--pc-accent-dim);
    color: var(--pc-accent-strong);
    font-size: 20px;
    font-weight: 800;
  }

  &__body { flex: 1; min-width: 0; }

  &__name {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    color: var(--pc-ink);
  }

  &__sub {
    margin: 2px 0 0;
    font-size: 14px;
    color: var(--pc-muted);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--pc-border-soft);

    span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: var(--pc-text-secondary);
    }
  }
}

.pp-leads {
  &__head {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }

  &__title {
    margin: 0;
    font-size: 19px;
    font-weight: 700;
    color: var(--pc-ink);
  }

  &__count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 24px;
    height: 24px;
    padding: 0 10px;
    background: var(--pc-surface);
    border: 1px solid var(--pc-border);
    border-radius: 12px;
    font-size: 12px;
    font-weight: 600;
    color: var(--pc-muted);
  }
}

.pp-welcome {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--pc-info-bg);
  border: 1px solid var(--pc-accent-border);
  color: var(--pc-info-text);
  font-size: 13.5px;
  font-weight: 600;

  :deep(.icon) { flex-shrink: 0; color: var(--pc-accent-ink); }

  &__close {
    margin-left: auto;
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    padding: 0 4px;
    opacity: 0.6;

    &:hover { opacity: 1; }
  }
}

.pp-lead-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

@media (max-width: 640px) {
  .pp-head { flex-direction: column; align-items: flex-start; }
  .pp-head__title { font-size: 24px; }
}
</style>
