// tests/finance-access.test.ts
/**
 * Финансовый контур: кто видит финансы.
 * Правило: только роли из FINANCE_ROLES (admin, manager); fail-closed.
 */
import { describe, it, expect } from 'vitest'
import { FINANCE_ROLES, isFinanceRole } from '../shared/constants/finance'
import {
  resolveFinanceAccess,
  hasFinanceAccess,
  canSeeObjectFinances,
  getEventFinanceAccess,
  eventCanSeeAllFinances
} from '../server/utils/financeAccess'

type AnyUser = Parameters<typeof resolveFinanceAccess>[0]

function user(role: string, extra: Record<string, unknown> = {}): AnyUser {
  return { id: 1, login: 'u', role, contractorType: null, contractorId: null, ...extra } as AnyUser
}

describe('FINANCE_ROLES / isFinanceRole', () => {
  it('финансы — только admin и manager', () => {
    expect([...FINANCE_ROLES]).toEqual(['admin', 'manager'])
    expect(isFinanceRole('admin')).toBe(true)
    expect(isFinanceRole('manager')).toBe(true)
  })

  it('master, worker, foreman, partner — без финансов', () => {
    for (const role of ['master', 'worker', 'foreman', 'partner']) {
      expect(isFinanceRole(role), role).toBe(false)
    }
  })

  it('fail-closed: пустая/неизвестная роль — без финансов', () => {
    expect(isFinanceRole('')).toBe(false)
    expect(isFinanceRole(null)).toBe(false)
    expect(isFinanceRole(undefined)).toBe(false)
    expect(isFinanceRole('superadmin')).toBe(false)
  })
})

describe('resolveFinanceAccess', () => {
  it('admin/manager → all = true', () => {
    expect(resolveFinanceAccess(user('admin')).all).toBe(true)
    expect(resolveFinanceAccess(user('manager')).all).toBe(true)
  })

  it('остальные роли → all = false и пустой список объектов', () => {
    for (const role of ['master', 'worker', 'foreman', 'partner']) {
      const access = resolveFinanceAccess(user(role))
      expect(access.all, role).toBe(false)
      expect(access.objectIds.size, role).toBe(0)
    }
  })

  it('fail-closed: нет пользователя → финансов нет', () => {
    expect(resolveFinanceAccess(null).all).toBe(false)
    expect(resolveFinanceAccess(undefined).all).toBe(false)
    expect(hasFinanceAccess(null)).toBe(false)
  })

  it('self-контрагент заполняется для мастера/рабочего/прораба', () => {
    const access = resolveFinanceAccess(user('worker', { contractorType: 'worker', contractorId: 7 }))
    expect(access.self).toEqual({ type: 'worker', id: 7 })
    expect(access.all).toBe(false)
  })

  it('партнёр получает свой partnerId', () => {
    const access = resolveFinanceAccess(user('partner'))
    expect(access.partnerId).toBe(1)
    expect(access.all).toBe(false)
  })
})

describe('canSeeObjectFinances', () => {
  it('финансовая роль видит любой объект', () => {
    const access = resolveFinanceAccess(user('admin'))
    expect(canSeeObjectFinances(access, 5)).toBe(true)
    expect(canSeeObjectFinances(access, null)).toBe(true)
  })

  it('не-финансовая роль не видит объект без точечного гранта', () => {
    const access = resolveFinanceAccess(user('foreman'))
    expect(canSeeObjectFinances(access, 5)).toBe(false)
    expect(canSeeObjectFinances(access, null)).toBe(false)
  })

  it('точечный грант (задел) открывает только указанный объект', () => {
    const access = {
      all: false,
      objectIds: new Set<number>([5]),
      self: null,
      partnerId: null
    }
    expect(canSeeObjectFinances(access, 5)).toBe(true)
    expect(canSeeObjectFinances(access, 6)).toBe(false)
  })
})

describe('getEventFinanceAccess / eventCanSeeAllFinances', () => {
  it('кэширует доступ на event.context и читает его из user', () => {
    const event = { context: { user: user('worker', { contractorType: 'worker', contractorId: 3 }) } } as any
    expect(eventCanSeeAllFinances(event)).toBe(false)
    expect(getEventFinanceAccess(event).all).toBe(false)

    const adminEvent = { context: { user: user('admin') } } as any
    expect(eventCanSeeAllFinances(adminEvent)).toBe(true)
  })
})
