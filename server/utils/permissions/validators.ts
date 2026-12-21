// server/utils/permissions/validators.ts
/**
 * Валидаторы входящих данных для API системы прав
 *
 * Использует:
 * - Zod-схемы из shared/types/permissions (PagePermissionsSchema)
 * - Enum-валидаторы из shared/constants (PageSlugSchema, PageActionSchema)
 * - Константы ролей из shared/constants/roles (VALID_ROLES, Role)
 *
 * Архитектурный принцип: все переиспользуемые схемы живут в shared/,
 * здесь только специфичные для серверных API схемы.
 *
 * Модель прав:
 * - canView — Read-Only Access (возвращён для поддержки режима «только просмотр»)
 * - canCreate, canEdit, canDelete, canSpecial — CRUD операции
 * - Видимость: canView || canCreate || canEdit || canDelete || canSpecial
 */
import { z } from 'zod'
import { createError } from 'h3'
import {
  VALID_ROLES,
  type Role
} from 'shared/constants/roles'
import {
  PageSlugSchema,
  PageActionSchema
} from 'shared/constants/permissions'
import {
  PagePermissionsSchema
} from 'shared/types/permissions'

// ============================================
// РОЛЕВАЯ СХЕМА (используется в валидаторах ниже)
// ============================================

/**
 * Zod-схема для валидации роли
 * Автоматически синхронизируется с VALID_ROLES через z.enum
 */
export const RoleSchema = z.enum(VALID_ROLES)

// ============================================
// ХЕЛПЕРЫ
// ============================================

/**
 * Проверить что строка является валидной ролью (type guard)
 * Делегирует проверку в zod — единый источник истины
 */
export function isValidRole(role: string): role is Role {
  return RoleSchema.safeParse(role).success
}

/**
 * Обернуть zod-ошибку в HTTP 400
 * Формирует человекочитаемое сообщение из всех issues
 */
function throwZodError(error: z.ZodError, context?: string): never {
  const issues = error.issues.map((issue) => {
    const path = issue.path.join('.')
    return `${path}: ${issue.message}`
  })
  throw createError({
    statusCode: 400,
    statusMessage: `Ошибка валидации${context ? ` (${context})` : ''}: ${issues.join('; ')}`
  })
}

// ============================================
// ZOD-СХЕМЫ (специфичные для серверных API)
// ============================================

/**
 * Схема для обновления прав роли
 * permissions: Record<PageSlug, PagePermissions>
 *
 * ✅ canView возвращается — для поддержки Read-Only Access
 */
export const UpdateRolePermissionsSchema = z.object({
  description: z.string().max(500).optional(),
  permissions: z.record(PageSlugSchema, PagePermissionsSchema).refine(
    (perms) => Object.keys(perms).length > 0,
    { message: 'Необходимо указать хотя бы одну страницу' }
  )
})

/**
 * Схема для копирования прав между ролями
 * from и to должны быть валидными ролями и различаться
 */
export const CopyRolePermissionsSchema = z.object({
  from: RoleSchema,
  to: RoleSchema
}).refine(
  (data) => data.from !== data.to,
  { message: 'Нельзя копировать роль в саму себя', path: ['to'] }
)

/**
 * Схема для одного переопределения прав пользователя
 * pageSlug валидируется через PageSlugSchema (enum из shared)
 *
 * ✅ canView возвращается — для поддержки Read-Only override'ов
 * null = использовать права роли (сброс override для этого поля)
 */
export const UserOverrideSchema = z.object({
  pageSlug: PageSlugSchema,
  canView: z.boolean().optional().nullable(),
  canCreate: z.boolean().optional().nullable(),
  canEdit: z.boolean().optional().nullable(),
  canDelete: z.boolean().optional().nullable(),
  canSpecial: z.boolean().optional().nullable(),
  reason: z.string().max(500).optional(),
  expiresAt: z.string().datetime().optional()
})

/**
 * Схема для batch-применения переопределений
 */
export const UserOverridesSchema = z.object({
  overrides: z.array(UserOverrideSchema).min(1, {
    message: 'Необходимо указать хотя бы одно переопределение'
  })
})

/**
 * Схема для query-параметров списка пользователей
 */
export const UsersQuerySchema = z.object({
  role: RoleSchema.optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  withOverrides: z.coerce.boolean().default(false)
})

/**
 * Схема для создания новой страницы (только для админов)
 */
export const CreatePageSchema = z.object({
  slug: PageSlugSchema,
  name: z.string().min(1).max(255),
  description: z.string().max(500).optional(),
  icon: z.string().max(50).optional(),
  order: z.number().int().min(0).default(0),
  hasCreate: z.boolean().default(false),
  hasEdit: z.boolean().default(false),
  hasDelete: z.boolean().default(false),
  hasSpecial: z.boolean().default(false)
})

/**
 * Схема для обновления существующей страницы
 */
export const UpdatePageSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(500).nullable().optional(),
  icon: z.string().max(50).nullable().optional(),
  order: z.number().int().min(0).optional(),
  hasCreate: z.boolean().optional(),
  hasEdit: z.boolean().optional(),
  hasDelete: z.boolean().optional(),
  hasSpecial: z.boolean().optional(),
  isActive: z.boolean().optional()
})

// ============================================
// ВАЛИДАТОРЫ (обёртки над zod для API endpoints)
// ============================================

/**
 * Валидация для PUT /api/permissions/roles/[role]
 */
export function validateUpdateRolePermissions(data: unknown) {
  const result = UpdateRolePermissionsSchema.safeParse(data)
  if (!result.success) {
    throwZodError(result.error, 'обновление прав роли')
  }
  return result.data
}

/**
 * Валидация для POST /api/permissions/roles/copy
 */
export function validateCopyRolePermissions(data: unknown) {
  const result = CopyRolePermissionsSchema.safeParse(data)
  if (!result.success) {
    throwZodError(result.error, 'копирование прав')
  }
  return result.data
}

/**
 * Валидация для POST /api/permissions/users/[id]/overrides
 */
export function validateUserOverrides(data: unknown) {
  const result = UserOverridesSchema.safeParse(data)
  if (!result.success) {
    throwZodError(result.error, 'переопределения пользователя')
  }
  return result.data
}

/**
 * Валидация query-параметров для GET /api/permissions/users
 */
export function validateUsersQuery(query: Record<string, string | undefined>) {
  const result = UsersQuerySchema.safeParse(query)
  if (!result.success) {
    throwZodError(result.error, 'параметры запроса')
  }
  return result.data
}

/**
 * Валидация тела запроса для POST /api/permissions/pages
 */
export function validateCreatePage(data: unknown) {
  const result = CreatePageSchema.safeParse(data)
  if (!result.success) {
    throwZodError(result.error, 'создание страницы')
  }
  return result.data
}

/**
 * Валидация тела запроса для PUT /api/permissions/pages/[slug]
 */
export function validateUpdatePage(data: unknown) {
  const result = UpdatePageSchema.safeParse(data)
  if (!result.success) {
    throwZodError(result.error, 'обновление страницы')
  }
  return result.data
}

/**
 * Валидация slug страницы из URL-параметра
 */
export function validatePageSlugParam(slug: unknown) {
  const result = PageSlugSchema.safeParse(slug)
  if (!result.success) {
    throw createError({
      statusCode: 400,
      statusMessage: `Некорректный slug страницы: ${String(slug)}`
    })
  }
  return result.data
}

/**
 * Валидация роли из URL-параметра
 */
export function validateRoleParam(role: unknown) {
  const result = RoleSchema.safeParse(role)
  if (!result.success) {
    throw createError({
      statusCode: 400,
      statusMessage: `Некорректная роль: ${String(role)}`
    })
  }
  return result.data
}

// ============================================
// ЭКСПОРТ ТИПОВ (type inference из zod)
// ============================================

export type UpdateRolePermissionsInput = z.infer<typeof UpdateRolePermissionsSchema>
export type CopyRolePermissionsInput = z.infer<typeof CopyRolePermissionsSchema>
export type UserOverrideInput = z.infer<typeof UserOverrideSchema>
export type UserOverridesInput = z.infer<typeof UserOverridesSchema>
export type UsersQueryInput = z.infer<typeof UsersQuerySchema>
export type CreatePageInput = z.infer<typeof CreatePageSchema>
export type UpdatePageInput = z.infer<typeof UpdatePageSchema>

// ============================================
// ПАКЕТНЫЙ API МАТРИЦЫ ДОСТУПА (PUT /api/permissions/matrix)
// ============================================

/**
 * Цель изменения: роль или конкретный пользователь
 */
export const MatrixTargetSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('role'), role: RoleSchema }),
  z.object({ type: z.literal('user'), userId: z.number().int().positive() })
])

/**
 * Переопределение прав пользователя для одной страницы
 * null = наследовать от роли; отсутствие поля = не менять
 */
export const MatrixUserOverrideSchema = z.object({
  canView: z.boolean().nullable().optional(),
  canCreate: z.boolean().nullable().optional(),
  canEdit: z.boolean().nullable().optional(),
  canDelete: z.boolean().nullable().optional(),
  canSpecial: z.boolean().nullable().optional(),
  reason: z.string().max(500).nullable().optional(),
  expiresAt: z.string().max(64).nullable().optional()
})

/**
 * Изменение одной страницы в матрице:
 * - для роли: permissions
 * - для пользователя: override (null = удалить override)
 */
export const MatrixChangeSchema = z.object({
  pageSlug: PageSlugSchema,
  permissions: PagePermissionsSchema.optional(),
  override: MatrixUserOverrideSchema.nullable().optional()
})

/**
 * Тело PUT /api/permissions/matrix
 */
export const PermissionMatrixSchema = z.object({
  target: MatrixTargetSchema,
  baseVersion: z.string().max(100).nullable().optional(),
  changes: z.array(MatrixChangeSchema).min(1, {
    message: 'Необходимо указать хотя бы одно изменение'
  })
})

/**
 * Валидация тела PUT /api/permissions/matrix
 * + проверка соответствия target ↔ payload (permissions для роли, override для пользователя)
 */
export function validatePermissionMatrix(data: unknown) {
  const result = PermissionMatrixSchema.safeParse(data)
  if (!result.success) {
    throwZodError(result.error, 'матрица доступа')
  }

  const parsed = result.data

  if (parsed.target.type === 'role') {
    for (const change of parsed.changes) {
      if (!change.permissions) {
        throw createError({
          statusCode: 400,
          statusMessage: `Для роли не переданы права страницы "${change.pageSlug}"`
        })
      }
      if (change.override !== undefined) {
        throw createError({
          statusCode: 400,
          statusMessage: `Для роли нельзя передавать override (страница "${change.pageSlug}")`
        })
      }
    }
  } else {
    for (const change of parsed.changes) {
      if (change.override === undefined) {
        throw createError({
          statusCode: 400,
          statusMessage: `Для пользователя не передано переопределение страницы "${change.pageSlug}"`
        })
      }
      if (change.permissions !== undefined) {
        throw createError({
          statusCode: 400,
          statusMessage: `Для пользователя нельзя передавать permissions (страница "${change.pageSlug}")`
        })
      }
    }
  }

  return parsed
}

// ============================================
// ТИПЫ ПАКЕТНОГО API МАТРИЦЫ
// ============================================

export type MatrixTargetInput = z.infer<typeof MatrixTargetSchema>
export type MatrixUserOverrideInput = z.infer<typeof MatrixUserOverrideSchema>
export type MatrixChangeInput = z.infer<typeof MatrixChangeSchema>
export type PermissionMatrixInput = z.infer<typeof PermissionMatrixSchema>
