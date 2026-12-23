<!-- app/components/pages/Cabinet/Objects/documents/index.vue -->
<template>
  <div class="documents-tab">
    <!-- ═══════════════════════════════════════════════════════════ -->
    <!-- Сводный режим: документы по каждому объекту организации      -->
    <!-- ═══════════════════════════════════════════════════════════ -->
    <template v-if="mode === 'group'">
      <div v-if="!documents?.length" class="group-docs-empty">
        <Icon name="mdi:file-document-multiple-outline" size="28" />
        <span>Документов по объектам организации пока нет</span>
      </div>

      <div v-else class="group-docs">
        <section v-for="doc in documents" :key="doc.object.id" class="group-doc">
          <button class="group-doc__header" type="button" @click="toggle(doc.object.id)">
            <span class="group-doc__dot" :class="`group-doc__dot--${doc.object.status}`" />
            <span class="group-doc__name">{{ doc.object.name }}</span>
            <span v-if="doc.object.address" class="group-doc__address">{{ doc.object.address }}</span>
            <span class="group-doc__count">
              смет: {{ doc.budget?.length || 0 }} · актов: {{ doc.acts?.length || 0 }} · счетов: {{ doc.invoices?.length || 0 }}
            </span>
            <Icon
              name="mdi:chevron-down"
              size="18"
              class="group-doc__chevron"
              :class="{ 'group-doc__chevron--collapsed': isCollapsed(doc.object.id) }"
            />
          </button>

          <div v-show="!isCollapsed(doc.object.id)" class="group-doc__body">
            <PagesCabinetObjectsDocumentsContractStatus
              :object="{ ...doc.object, contract: doc.contract }"
              :is-admin="isAdmin"
              @refresh="$emit('refresh')"
            />

            <PagesCabinetObjectsDocumentsBudget
              :object-id="doc.object.id"
              :is-admin="isAdmin"
              :object-income="doc.object.finance?.totalIncome || 0"
              :preloaded="doc.budget"
              :refresh-key="refreshKey"
              @refresh="$emit('refresh')"
            />

            <PagesCabinetObjectsDocumentsActs
              :object-id="doc.object.id"
              :items="doc.acts"
              :is-admin="isAdmin"
              @refresh="$emit('refresh')"
            />

            <PagesCabinetObjectsDocumentsInvoices
              :object-id="doc.object.id"
              :invoices="doc.invoices"
              :is-admin="isAdmin"
              @add="$emit('refresh')"
              @update="$emit('refresh')"
              @delete="$emit('refresh')"
            />
          </div>
        </section>
      </div>
    </template>

    <!-- ═══════════════════════════════════════════════════════════ -->
    <!-- Обычный режим: документы одного объекта                    -->
    <!-- ═══════════════════════════════════════════════════════════ -->
    <template v-else>
      <PagesCabinetObjectsDocumentsContractStatus
        :object="object"
        :is-admin="isAdmin"
        @refresh="$emit('refresh')"
      />

      <PagesCabinetObjectsDocumentsBudget
        :object-id="objectId"
        :is-admin="isAdmin"
        :object-income="object.finances?.totalIncome || 0"
        :refresh-key="refreshKey"
        @refresh="$emit('refresh')"
      />

      <PagesCabinetObjectsDocumentsActs
        :object-id="objectId"
        :items="object.acts"
        :is-admin="isAdmin"
        @refresh="$emit('refresh')"
      />

      <PagesCabinetObjectsDocumentsInvoices
        :object-id="objectId"
        :invoices="object.invoices"
        :is-admin="isAdmin"
        @add="$emit('refresh')"
        @update="$emit('refresh')"
        @delete="$emit('refresh')"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  object: any
  objectId: number
  isAdmin?: boolean
  mode?: 'object' | 'group'
  documents?: any[]
  /** Тик realtime-обновлений от страницы объекта (прокидывается в смету) */
  refreshKey?: number
}>()

defineEmits(['refresh'])

const collapsed = ref<Set<number>>(new Set())

watch(
  () => (props.documents || []).map(doc => doc.object.id).join(','),
  () => { collapsed.value = new Set() }
)

function isCollapsed(id: number) {
  return collapsed.value.has(id)
}

function toggle(id: number) {
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}
</script>

<style lang="scss" scoped>
.documents-tab {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.group-docs {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.group-docs-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 50px 20px;
  color: var(--crm-text-muted);
  font-size: var(--crm-text-sm);
}

.group-doc {
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;

  &__header {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 11px 14px;
    background: var(--crm-bg-elevated);
    border: none;
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    text-align: left;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-bg-overlay);
    }
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--crm-text-disabled);

    &--active { background: var(--crm-success); }
    &--waiting { background: var(--crm-warning); }
    &--completed { background: var(--crm-text-muted); }
    &--canceled { background: var(--crm-danger); }
  }

  &__name {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__address {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__count {
    margin-left: auto;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
  }

  &__chevron {
    color: var(--crm-text-muted);
    transition: var(--crm-transition);
    flex-shrink: 0;

    &--collapsed {
      transform: rotate(-90deg);
    }
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 14px;
    background: var(--crm-bg-surface);
  }
}

@media (max-width: 767.98px) {
  .group-doc__count {
    display: none;
  }
}
</style>
