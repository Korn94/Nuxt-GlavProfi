// tests/auth-route-rules.test.ts
/**
 * Проверка маршрутизации прав (server/utils/authRouteRules.ts + реальная
 * политика PROTECTED_PATHS из server/middleware/auth.ts).
 *
 * Главное, что фиксируем:
 * - выигрывает САМОЕ СПЕЦИФИЧНОЕ правило (общий префикс больше не затеняет вложенные);
 * - финансовые эндпоинты объектов закрыты финансовым контуром (type: 'custom');
 * - мутации объектов требуют edit/delete, а не view;
 * - подневка (daily-work) доступна по праву страницы daily-work (прораб видит ставки);
 * - если путь совпал с шаблоном, но ветки для метода нет — fail-closed.
 */
import { describe, it, expect } from 'vitest'
import {
  matchPath,
  patternSpecificity,
  resolveRequirement
} from '../server/utils/authRouteRules'
import { PROTECTED_PATHS } from '../server/middleware/auth'

type Requirement = { type: string; value: unknown; action?: string; methods?: string[] }

function resolve(path: string, method: string) {
  return resolveRequirement(PROTECTED_PATHS as Record<string, Requirement | Requirement[]>, path, method)
}

function req(path: string, method: string): Requirement | null {
  return resolve(path, method).requirement
}

describe('matchPath / patternSpecificity', () => {
  it('простой шаблон матчит вложенные пути (как префикс)', () => {
    expect(matchPath('/api/objects', '/api/objects')).toBe(true)
    expect(matchPath('/api/objects', '/api/objects/5/budget')).toBe(true)
  })

  it('шаблон с [id] матчит ровно один сегмент', () => {
    expect(matchPath('/api/objects/[id]/budget', '/api/objects/5/budget')).toBe(true)
    expect(matchPath('/api/objects/[id]/budget', '/api/objects/5/budget/x')).toBe(false)
  })

  it('специфичность растёт с числом сегментов и статических частей', () => {
    expect(patternSpecificity('/api/objects/[id]/budget'))
      .toBeGreaterThan(patternSpecificity('/api/objects'))
    expect(patternSpecificity('/api/objects/active'))
      .toBeGreaterThan(patternSpecificity('/api/objects'))
    expect(patternSpecificity('/api/admin/logs'))
      .toBeGreaterThan(patternSpecificity('/api/admin/**'))
  })
})

describe('resolveRequirement (чистая логика)', () => {
  const rules = {
    '/api/objects': [
      { name: 'objects-view', methods: ['GET'] },
      { name: 'objects-create', methods: ['POST'] }
    ],
    '/api/objects/[id]/budget': { name: 'finance-budget', methods: ['GET'] }
  }

  it('выигрывает более специфичное правило, а не первое в объекте', () => {
    const result = resolveRequirement(rules, '/api/objects/5/budget', 'GET')
    expect(result.requirement?.name).toBe('finance-budget')
  })

  it('fail-closed: метод не разрешён — methodNotAllowed', () => {
    const result = resolveRequirement(rules, '/api/objects/5/budget', 'DELETE')
    expect(result.requirement).toBeNull()
    expect(result.methodNotAllowed).toBe(true)
  })

  it('незащищённый путь — requirement null и methodNotAllowed false', () => {
    const result = resolveRequirement(rules, '/api/unknown/path', 'GET')
    expect(result.requirement).toBeNull()
    expect(result.methodNotAllowed).toBe(false)
  })
})

describe('PROTECTED_PATHS: объекты', () => {
  it('GET /api/objects — право objects.view (обычное правило)', () => {
    const r = req('/api/objects', 'GET')
    expect(r).toMatchObject({ type: 'page', value: 'objects', action: 'view' })
  })

  it('финансовые подресурсы объекта закрыты финансовым контуром (custom)', () => {
    for (const path of [
      '/api/objects/5/budget',
      '/api/objects/5/balance',
      '/api/objects/5/operations',
      '/api/objects/5/comings',
      '/api/objects/5/expenses',
      '/api/objects/5/invoices',
      '/api/objects/5/acts',
      '/api/objects/5/contract'
    ]) {
      const r = req(path, 'GET')
      expect(r?.type, `${path} должен быть custom (финконтур)`).toBe('custom')
      expect(typeof r?.value).toBe('function')
    }
  })

  it('карточка объекта (/full, /group) остаётся доступной (ответ санитайзится)', () => {
    expect(req('/api/objects/5/full', 'GET')).toMatchObject({
      type: 'page', value: 'objects', action: 'view'
    })
    expect(req('/api/objects/5/group', 'GET')).toMatchObject({
      type: 'page', value: 'objects', action: 'view'
    })
  })

  it('мутации объекта требуют edit/delete, а НЕ view', () => {
    expect(req('/api/objects', 'POST')).toMatchObject({ type: 'page', value: 'objects', action: 'create' })
    expect(req('/api/objects/5', 'PUT')).toMatchObject({ type: 'page', value: 'objects', action: 'edit' })
    expect(req('/api/objects/5', 'DELETE')).toMatchObject({ type: 'page', value: 'objects', action: 'delete' })
  })

  it('мутации бюджета/актов/счетов — финансовый контур', () => {
    for (const [path, method] of [
      ['/api/objects/5/budget', 'POST'],
      ['/api/objects/budget/7', 'PUT'],
      ['/api/objects/budget/7', 'DELETE'],
      ['/api/objects/budget/7/status', 'PUT'],
      ['/api/objects/5/acts', 'POST'],
      ['/api/objects/acts/7', 'PUT'],
      ['/api/objects/5/invoices', 'POST'],
      ['/api/objects/invoices/7', 'DELETE'],
      ['/api/objects/contract/7', 'PUT']
    ] as const) {
      const r = req(path, method)
      expect(r?.type, `${method} ${path}`).toBe('custom')
    }
  })
})

describe('PROTECTED_PATHS: работы, подневка, договорённости', () => {
  it('оплата работ и договорённости — финансовый контур', () => {
    expect(req('/api/works/pay-work/5', 'POST')?.type).toBe('custom')
    expect(req('/api/works/create-and-pay', 'POST')?.type).toBe('custom')
    expect(req('/api/works/agreements', 'GET')?.type).toBe('custom')
    expect(req('/api/works/agreements/7', 'GET')?.type).toBe('custom')
    expect(req('/api/works/agreements/7/accept', 'POST')?.type).toBe('custom')
  })

  it('подневка доступна по праву страницы daily-work (не финконтур)', () => {
    for (const path of [
      '/api/works/daily-work/active-objects',
      '/api/works/daily-work/daily-assignments',
      '/api/works/daily-work/workers-with-daily-rate'
    ]) {
      expect(req(path, 'GET'), path).toMatchObject({
        type: 'page', value: 'daily-work', action: 'view'
      })
    }
    expect(req('/api/works/daily-work/bulk', 'POST')).toMatchObject({
      type: 'page', value: 'daily-work', action: 'create'
    })
  })

  it('журнал изменений и ставки подневки — спец. операция daily-work.special', () => {
    expect(req('/api/works/daily-work/log', 'GET')).toMatchObject({
      type: 'page', value: 'daily-work', action: 'special'
    })
    expect(req('/api/works/daily-work/rates', 'GET')).toMatchObject({
      type: 'page', value: 'daily-work', action: 'special'
    })
    expect(req('/api/works/daily-work/rates/master/5', 'PATCH')).toMatchObject({
      type: 'page', value: 'daily-work', action: 'special'
    })
  })

  it('«Мои договорённости» — self-эндпоинт (не затеняется правилом /api/works)', () => {
    const r = req('/api/works/agreements/mine', 'GET')
    expect(r?.type).toBe('custom')
    expect(r?.value).toBeTypeOf('function')
  })

  it('создание/удаление работы — отдельные проверки (works или daily-work)', () => {
    expect(req('/api/works', 'GET')).toMatchObject({ type: 'page', value: 'works', action: 'view' })
    expect(req('/api/works', 'POST')?.type).toBe('custom')
    expect(req('/api/works/5', 'DELETE')?.type).toBe('custom')
    expect(req('/api/works/5', 'PUT')).toMatchObject({ type: 'page', value: 'works', action: 'edit' })
  })
})

describe('PROTECTED_PATHS: контрагенты, операции, партнёры, админка', () => {
  it('self-эндпоинты контрагента не затеняются правилом /api/contractors/[type]', () => {
    for (const path of [
      '/api/contractors/me',
      '/api/contractors/me/incomes',
      '/api/contractors/me/expenses',
      '/api/contractors/me/daily-stats',
      '/api/contractors/me/daily-recent'
    ]) {
      expect(req(path, 'GET')?.type, path).toBe('custom')
    }
  })

  it('чтение чужих контрагентов — право страницы, финансы и запись — финконтур', () => {
    expect(req('/api/contractors/worker', 'GET')).toMatchObject({
      type: 'page', value: 'contractors', action: 'view'
    })
    expect(req('/api/contractors/worker/5', 'GET')).toMatchObject({
      type: 'page', value: 'contractors', action: 'view'
    })
    expect(req('/api/contractors/worker/5/incomes', 'GET')?.type).toBe('custom')
    expect(req('/api/contractors/worker/5/expenses', 'GET')?.type).toBe('custom')
    expect(req('/api/contractors/worker/5', 'PUT')?.type).toBe('custom')
    expect(req('/api/contractors/worker', 'POST')?.type).toBe('custom')
  })

  it('операции и баланс — финансовый контур', () => {
    for (const path of [
      '/api/comings',
      '/api/expenses',
      '/api/balance',
      '/api/salary-deductions'
    ]) {
      expect(req(path, 'GET')?.type, path).toBe('custom')
    }
  })

  it('партнёры (выплаты) — финансовый контур, личный кабинет партнёра — по роли', () => {
    expect(req('/api/partners', 'GET')?.type).toBe('custom')
    expect(req('/api/partner-leads/5', 'PUT')?.type).toBe('custom')
    expect(req('/api/partner/me', 'GET')?.type).toBe('custom')
  })

  it('/api/admin/logs — только admin, остальная админка — manager', () => {
    expect(req('/api/admin/logs', 'GET')).toMatchObject({ type: 'role', value: 'admin' })
    expect(req('/api/admin/dashboard', 'GET')).toMatchObject({ type: 'role', value: 'manager' })
  })
})
