<!-- // app/layouts/partner.vue -->
<!-- Layout личного кабинета партнёра: две темы (светлая / тёмная как в админке) + боковое меню -->
<!-- Палитра — CSS-переменные --pc-* из app/assets/styles/partner-theme.scss -->
<template>
  <div class="pc" :class="`pc--${themeStore.mode}`">
    <!-- Мобильная шапка -->
    <header class="pc-topbar">
      <button
        class="pc-topbar__burger"
        type="button"
        aria-label="Открыть меню"
        @click="sidebarOpen = true"
      >
        <Icon name="mdi:menu" size="22" />
      </button>
      <div class="pc-topbar__brand">
        <Icon name="mdi:handshake-outline" size="20" />
        <span>Кабинет партнёра</span>
      </div>
    </header>

    <!-- Затемнение на мобильных -->
    <transition name="pc-fade">
      <div v-if="sidebarOpen" class="pc-overlay" @click="sidebarOpen = false" />
    </transition>

    <!-- Боковое меню -->
    <aside class="pc-sidebar" :class="{ 'pc-sidebar--open': sidebarOpen }">
      <div class="pc-sidebar__brand" @click="sidebarOpen = false">
        <Icon name="mdi:handshake-outline" size="22" />
        <span>Кабинет партнёра</span>
      </div>

      <!-- Главное действие партнёра — всегда на виду -->
      <NuxtLink
        to="/cabinet/partner/new-lead"
        class="pc-sidebar__cta"
        @click="sidebarOpen = false"
      >
        <Icon name="mdi:account-plus-outline" size="18" />
        <span>Передать клиента</span>
      </NuxtLink>

      <nav class="pc-nav">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="pc-nav__link"
          :class="{ 'pc-nav__link--active': isActive(item.to) }"
          @click="sidebarOpen = false"
        >
          <span class="pc-nav__icon"><Icon :name="item.icon" size="18" /></span>
          <span class="pc-nav__label">{{ item.title }}</span>
        </NuxtLink>

        <!-- Переключатель темы — как одноимённый пункт меню в админке -->
        <div class="pc-nav__divider" />
        <button
          class="pc-nav__link pc-nav__theme"
          type="button"
          :title="themeToggleLabel"
          @click="themeStore.toggleTheme()"
        >
          <span class="pc-nav__icon"><Icon :name="themeToggleIcon" size="18" /></span>
          <span class="pc-nav__label">{{ themeToggleLabel }}</span>
        </button>
      </nav>

      <div class="pc-sidebar__foot">
        <div class="pc-sidebar__user">
          <div class="pc-sidebar__avatar">{{ userInitials }}</div>
          <div class="pc-sidebar__info">
            <span class="pc-sidebar__name">{{ displayName }}</span>
            <span class="pc-sidebar__role">Партнёр</span>
          </div>
        </div>
        <button class="pc-sidebar__logout" type="button" @click="handleLogout" title="Выйти">
          <Icon name="mdi:logout" size="18" />
        </button>
      </div>
    </aside>

    <!-- Контент -->
    <main class="pc-main">
      <div class="pc-main__inner">
        <NuxtPage />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from 'stores/auth'
import { usePartnerThemeStore } from 'stores/settings/partnerTheme'
import { partnerThemeToggleIcon, partnerThemeToggleLabel } from '~/utils/partnerTheme'

const authStore = useAuthStore()
const themeStore = usePartnerThemeStore()
const router = useRouter()
const route = useRoute()

const sidebarOpen = ref(false)

// ── Тема кабинета (светлая / тёмная) ─────────────────────────────────
// Выбор хранится в cookie `partner_theme_mode` (см. stores/settings/partnerTheme.ts).
const themeToggleLabel = computed(() => partnerThemeToggleLabel(themeStore.mode))
const themeToggleIcon = computed(() => partnerThemeToggleIcon(themeStore.mode))

onMounted(() => {
  // Подхватить тему из cookie и продублировать класс на body
  // (для телепортированных уведомлений — см. body.pc--dark в partner-theme.scss)
  themeStore.initTheme()
})

onUnmounted(() => {
  // Убираем классы темы с body: иначе после выхода из кабинета партнёра
  // (SPA-переход на публичную страницу) они продолжали бы действовать
  document.body.classList.remove('pc--dark', 'pc--light')
})

const navItems = [
  { to: '/cabinet/partner', title: 'Главная', icon: 'mdi:home-outline' },
  { to: '/cabinet/partner/new-lead', title: 'Передать клиента', icon: 'mdi:account-plus-outline' },
  { to: '/cabinet/partner/check-phone', title: 'Проверить клиента', icon: 'mdi:phone-search-outline' },
  { to: '/cabinet/partner/payouts', title: 'Выплаты', icon: 'mdi:wallet-outline' },
  { to: '/cabinet/partner/history', title: 'История', icon: 'mdi:history' },
]

function isActive(to: string): boolean {
  return route.path === to
}

const displayName = computed(() => authStore.user?.name || 'Партнёр')

const userInitials = computed(() => {
  const name = authStore.user?.name || ''
  const parts = name.split(' ').filter(Boolean)
  if (!parts.length) return 'П'
  return parts.slice(0, 2).map((w) => w[0]).join('').toUpperCase()
})

async function handleLogout() {
  await authStore.logout()
  router.push('/login')
}
</script>

<style lang="scss">
@use '@/assets/styles/partner-theme.scss';

.pc {
  min-height: 100vh;
  background: var(--pc-bg);
  color: var(--pc-ink);
  font-family: 'Rubik', sans-serif;
  line-height: 1.45;
  // Нативные контролы (инпуты, скроллбары) в цвет выбранной темы
  color-scheme: var(--pc-color-scheme);
}

.pc-sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: 250px;
  background: var(--pc-surface);
  border-right: 1px solid var(--pc-border);
  box-shadow: var(--pc-shadow);
  display: flex;
  flex-direction: column;
  z-index: 120;

  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 20px 20px 18px;
    font-size: 16px;
    font-weight: 700;
    color: var(--pc-ink);
    border-bottom: 1px solid var(--pc-border-soft);
    cursor: pointer;

    .icon { color: var(--pc-accent); }
  }

  &__cta {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin: 14px 12px 2px;
    padding: 11px 12px;
    border-radius: 11px;
    background: var(--pc-btn-primary-bg);
    color: var(--pc-btn-primary-text);
    text-decoration: none;
    font-size: 14px;
    font-weight: 700;
    transition: transform 0.15s ease, opacity 0.15s ease;

    &:hover {
      transform: translateY(-1px);
      opacity: 0.92;
      color: var(--pc-btn-primary-text);
    }
  }

  &__foot {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    border-top: 1px solid var(--pc-border-soft);
    margin-top: auto;
  }

  &__user { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; }

  &__avatar {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--pc-accent-dim);
    color: var(--pc-accent-strong);
    font-weight: 700;
    font-size: 14px;
    flex-shrink: 0;
  }

  &__info { display: flex; flex-direction: column; min-width: 0; }

  &__name {
    font-size: 13px;
    font-weight: 600;
    color: var(--pc-ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__role { font-size: 12px; color: var(--pc-muted); }

  &__logout {
    width: 34px;
    height: 34px;
    border-radius: 9px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 1px solid transparent;
    color: var(--pc-muted);
    cursor: pointer;
    flex-shrink: 0;
    transition: all 0.15s ease;

    &:hover {
      background: var(--pc-danger-bg);
      border-color: var(--pc-danger-border);
      color: var(--pc-danger);
    }
  }
}

.pc-nav {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  overflow-y: auto;

  &__link {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 12px;
    border-radius: 10px;
    color: var(--pc-text-secondary);
    text-decoration: none;
    font-size: 14px;
    font-weight: 500;
    transition: background 0.15s ease, color 0.15s ease;

    &:hover { background: var(--pc-nav-hover-bg); color: var(--pc-ink); }

    &--active {
      background: var(--pc-accent-dim);
      color: var(--pc-accent-strong);
      font-weight: 600;

      .pc-nav__icon { color: var(--pc-accent-strong); }
    }
  }

  // Переключатель темы — <button>, но выглядит как обычный пункт меню
  // (в админке переключение темы оформлено так же — Layout/Cabinet/Header/ui/crm.vue)
  &__theme {
    width: 100%;
    background: transparent;
    border: none;
    font-family: inherit;
    cursor: pointer;
    text-align: left;
  }

  &__divider {
    height: 1px;
    background: var(--pc-border-soft);
    margin: 8px 4px;
  }

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    color: var(--pc-icon-muted);
    flex-shrink: 0;
    transition: color 0.15s ease;
  }

  &__label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}

.pc-main {
  margin-left: 250px;
  padding: 32px 28px 80px;

  &__inner { max-width: 1080px; margin: 0 auto; }
}

.pc-topbar {
  display: none;
  position: sticky;
  top: 0;
  z-index: 110;
  height: 56px;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  background: var(--pc-surface);
  border-bottom: 1px solid var(--pc-border);

  &__burger {
    width: 38px;
    height: 38px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 1px solid var(--pc-border);
    border-radius: 9px;
    color: var(--pc-ink);
    cursor: pointer;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 700;
    color: var(--pc-ink);

    .icon { color: var(--pc-accent); }
  }
}

.pc-overlay {
  position: fixed;
  inset: 0;
  background: var(--pc-overlay);
  z-index: 115;
  backdrop-filter: blur(2px);
}

.pc-fade-enter-active,
.pc-fade-leave-active { transition: opacity 0.2s ease; }
.pc-fade-enter-from,
.pc-fade-leave-to { opacity: 0; }

@media (max-width: 767.98px) {
  .pc-topbar { display: flex; }

  .pc-sidebar {
    transform: translateX(-100%);
    transition: transform 0.25s ease;

    &--open { transform: translateX(0); }
  }

  .pc-main { margin-left: 0; padding: 24px 16px 60px; }
}
</style>
