<!-- app/pages/cabinet/invoices/print/[id].vue -->
<!-- Печатная форма счёта на оплату (открывается в новой вкладке, печать через браузер). -->
<template>
  <div class="inv-print">
    <div class="inv-print__toolbar no-print">
      <NuxtLink to="/cabinet/invoices" class="inv-print__link">
        ← К списку счетов
      </NuxtLink>
      <button type="button" class="inv-print__btn" @click="printPage">
        <Icon name="mdi:printer-outline" size="16" /> Печать / PDF
      </button>
    </div>

    <div v-if="loading" class="inv-print__state">Загрузка счёта…</div>
    <div v-else-if="error" class="inv-print__state inv-print__state--error">{{ error }}</div>
    <PagesCabinetInvoicesDocument v-else-if="invoice" :invoice="invoice" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import type { InvoiceDTO } from 'shared/types/invoices'
import { useApi } from '~/composables/useApi'

definePageMeta({
  layout: 'empy',
  middleware: ['auth', 'role'],
  allowedRoles: ['admin'],
})

useHead({
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  title: 'Счёт на оплату — печать',
})

const route = useRoute()
const api = useApi()

const invoice = ref<InvoiceDTO | null>(null)
const loading = ref(true)
const error = ref('')

function printPage() {
  window.print()
}

onMounted(async () => {
  try {
    const id = Number(route.params.id)
    if (!Number.isFinite(id) || id <= 0) {
      throw new Error('Неверный ID счёта')
    }
    const res = await api.get<{ invoice: InvoiceDTO }>(`/api/invoices/${id}`)
    invoice.value = res.invoice
  } catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Не удалось загрузить счёт'
  } finally {
    loading.value = false
  }
})
</script>

<style lang="scss">
.inv-print {
  min-height: 100vh;
  background: #e9edf2;
  padding: 16px 16px 32px;

  &__toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    max-width: 210mm;
    margin: 0 auto 12px;
  }

  &__link {
    color: #0f5c8c;
    font-size: 14px;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 16px;
    border: none;
    border-radius: 8px;
    background: #0f172a;
    color: #ffffff;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.2s ease;

    &:hover {
      background: #1e3a52;
    }
  }

  &__state {
    max-width: 210mm;
    margin: 0 auto;
    padding: 40px 16px;
    text-align: center;
    color: #4a5568;
    font-size: 14px;

    &--error {
      color: #c62828;
    }
  }
}

@media print {
  // Поля страницы задаёт сам лист счёта (.doc__sheet, 14/12 мм — как в превью),
  // поэтому поля @page обнуляем: иначе они складываются с полями листа,
  // контент вылезает за A4 и правая часть документа обрезается.
  @page {
    size: A4;
    margin: 0;
  }

  html,
  body {
    margin: 0;
    padding: 0;
    background: #ffffff !important;
  }

  // Скрываем кнопки/панели и прочий «хром» (layout empy — без шапки и подвала)
  .header-container,
  .scroll-top,
  .mobile-bottom-nav,
  .no-print {
    display: none !important;
  }

  .inv-print {
    background: #ffffff;
    padding: 0;
    min-height: auto;
  }
}
</style>
