<!-- app/components/pages/Cabinet/Objects/GroupCard.vue -->
<template>
  <div class="group-card" :class="{ 'group-card--empty': !group }">
    <!-- Организация задана -->
    <template v-if="group">
      <div class="group-card__main">
        <div class="group-card__icon">
          <Icon name="mdi:domain" size="20" />
        </div>

        <div class="group-card__info">
          <div class="group-card__name">
            {{ group.name }}
            <span class="group-card__count">{{ objectsCount }} {{ pluralObjects(objectsCount) }}</span>
          </div>

          <div v-if="contactsLine" class="group-card__contacts">
            <Icon name="mdi:account-details-outline" size="13" />
            {{ contactsLine }}
          </div>

          <div v-if="group.comment" class="group-card__comment">{{ group.comment }}</div>
        </div>
      </div>

      <div v-if="canEdit || canCreate" class="group-card__actions">
        <button v-if="canCreate" class="crm-btn crm-btn--ghost crm-btn--sm" type="button" @click="$emit('add')">
          <Icon name="mdi:plus" size="14" /> Объект
        </button>
        <button v-if="canEdit" class="crm-btn crm-btn--ghost crm-btn--sm" type="button" @click="$emit('attach')">
          <Icon name="mdi:link-variant" size="14" /> Привязать
        </button>
        <button v-if="canEdit" class="crm-btn crm-btn--ghost crm-btn--sm" type="button" @click="$emit('edit')">
          <Icon name="mdi:pencil-outline" size="14" /> Редактировать
        </button>
        <button v-if="canEdit" class="crm-btn crm-btn--ghost crm-btn--sm group-card__detach" type="button" @click="$emit('detach')">
          <Icon name="mdi:link-variant-off" size="14" /> Отвязать объект
        </button>
      </div>
    </template>

    <!-- Организации нет -->
    <template v-else>
      <div class="group-card__main">
        <div class="group-card__icon group-card__icon--muted">
          <Icon name="mdi:domain-off" size="20" />
        </div>
        <div class="group-card__info">
          <div class="group-card__name">Объект не привязан к организации</div>
          <div class="group-card__hint">
            Объедините объекты одного клиента, чтобы видеть совместные операции, документы и материалы.
          </div>
        </div>
      </div>

      <div v-if="canEdit || canCreate" class="group-card__actions">
        <button v-if="canCreate" class="crm-btn crm-btn--accent crm-btn--sm" type="button" @click="$emit('create')">
          <Icon name="mdi:plus" size="14" /> Создать организацию
        </button>
        <button v-if="canEdit" class="crm-btn crm-btn--ghost crm-btn--sm" type="button" @click="$emit('attach')">
          <Icon name="mdi:link-variant" size="14" /> Привязать к существующей
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  group: any | null
  objectsCount: number
  canEdit?: boolean
  canCreate?: boolean
}>()

defineEmits<{
  edit: []
  create: []
  attach: []
  detach: []
  add: []
}>()

const contactsLine = computed(() => {
  const group = props.group
  if (!group) return ''
  return [
    group.contactPerson,
    group.phone,
    group.email,
    group.inn ? `ИНН ${group.inn}` : null
  ].filter(Boolean).join(' · ')
})

function pluralObjects(count: number) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'объект'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'объекта'
  return 'объектов'
}
</script>

<style lang="scss" scoped>
.group-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 12px 16px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &--empty {
    border-style: dashed;
  }

  &__main {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  &__icon {
    width: 38px;
    height: 38px;
    border-radius: var(--crm-radius-md);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: var(--crm-accent-dim);
    color: var(--crm-accent);

    &--muted {
      background: var(--crm-bg-elevated);
      color: var(--crm-text-muted);
    }
  }

  &__info {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  &__name {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    color: var(--crm-text-muted);
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: 10px;
    padding: 1px 8px;
  }

  &__contacts {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    flex-wrap: wrap;
  }

  &__comment {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-secondary);
    white-space: pre-wrap;
  }

  &__hint {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__detach {
    color: var(--crm-danger);
  }
}

.crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: var(--crm-radius-md);
  font-weight: 500;
  cursor: pointer;
  transition: var(--crm-transition);

  &--sm {
    padding: 6px 10px;
    font-size: var(--crm-text-sm);
  }

  &--ghost {
    background: transparent;
    border: 1px solid var(--crm-border-hover);
    color: var(--crm-text-secondary);

    &:hover {
      background: var(--crm-bg-elevated);
      color: var(--crm-text-primary);
    }
  }

  &--accent {
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);

    &:hover {
      background: rgba(0, 195, 245, .25);
    }
  }
}

@media (max-width: 767.98px) {
  .group-card__actions {
    width: 100%;
  }
}
</style>
