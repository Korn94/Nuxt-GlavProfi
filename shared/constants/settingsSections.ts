// shared/constants/settingsSections.ts
/**
 * ⚙️ Подразделы общего раздела «Настройки» кабинета (/cabinet/settings).
 *
 * Единственное место, куда добавляется новый раздел настроек:
 * 1. Создать страницу app/pages/cabinet/settings/<id>.vue
 * 2. Добавить запись сюда — таб появится в переключателе
 *    (PagesCabinetSettingsSharedSectionTabs) автоматически.
 *
 * Общий shell раздела (заголовок «Настройки» + табы) —
 * app/components/pages/Cabinet/settings/index.vue.
 *
 * ⚠️ Файл лежит в shared/ (а не в app/config): папка `config` в .gitignore
 * (там приватные ключи), общие константы в git должны попадать.
 *
 * Права:
 * - alwaysShow: раздел доступен всем авторизованным (личные настройки);
 * - page + action: видимость по праву can(page, action) (usePermissions).
 */
import type { PageAction, PageSlug } from './permissions'

export interface SettingsSection {
  /** Стабильный идентификатор раздела (совпадает с именем файла страницы) */
  id: string
  /** Подпись на табе */
  label: string
  /** Подзаголовок в общем заголовке «Настройки», когда раздел активен */
  subtitle: string
  /** Иконка (Material Design Icons) */
  icon: string
  /** Маршрут раздела */
  to: string
  /** Показывать всем авторизованным (без проверки прав) */
  alwaysShow?: boolean
  /** Slug страницы прав для проверки видимости */
  page?: PageSlug
  /** Действие для проверки видимости (по умолчанию — view) */
  action?: PageAction
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: 'personal',
    label: 'Личные настройки',
    subtitle: 'Тема оформления и уведомления — сохраняются за вашим аккаунтом',
    icon: 'mdi:account-cog-outline',
    to: '/cabinet/settings/personal',
    alwaysShow: true
  },
  {
    id: 'permissions',
    label: 'Права доступа',
    subtitle: 'Права ролей и индивидуальные права пользователей',
    icon: 'mdi:shield-key',
    to: '/cabinet/settings/permissions',
    page: 'settings',
    action: 'view'
  }
]
