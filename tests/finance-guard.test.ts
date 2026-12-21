// tests/finance-guard.test.ts
/**
 * Санитайзер ответов «смешанных» эндпоинтов (server/utils/financeGuard.ts).
 * Без финансовой роли денежные поля УДАЛЯЮТСЯ (не обнуляются), ставится
 * financeHidden; для admin/manager ответ не меняется.
 */
import { describe, it, expect } from 'vitest'
import {
  guardObjectList,
  guardObjectRow,
  guardObjectFullPayload,
  guardGroupContext,
  guardMaterialList,
  guardMaterialRow,
  guardWorkList,
  guardWorkRow,
  guardContractorList,
  guardContractorRow
} from '../server/utils/financeGuard'
import { FINANCE_HIDDEN_FLAG } from '../shared/constants/finance'

const FINANCE_KEYS = [
  'totalIncome', 'totalWorks', 'profit', 'totalBalance', 'expenses',
  'materialIncoming', 'materialOutgoing', 'materialBalance',
  'contractAmount', 'invoiceStats', 'actStats', 'finance', 'finances',
  'budget', 'budgets', 'invoices', 'acts', 'contract', 'contracts',
  'totals', 'documentsByObject'
]

function ev(role: string) {
  return { context: { user: { id: 1, login: 'u', role } } } as any
}

function objectRow() {
  return {
    id: 5,
    name: 'Объект',
    status: 'active',
    address: 'ул. Ленина, 1',
    groupId: 2,
    groupName: 'ООО Ромашка',
    totalIncome: '100000.00',
    totalWorks: '40000.00',
    profit: '60000.00',
    totalBalance: '55000.00',
    expenses: 45000,
    materialIncoming: 10000,
    materialOutgoing: 5000,
    materialBalance: 5000,
    contractAmount: 120000,
    invoiceStats: { total: 3, signed: 2, amount: 90000, paidAmount: 70000 },
    actStats: { total: 2, signed: 1, amount: 50000, signedAmount: 20000 },
    contract: { id: 1, type: 'fixed', status: 'signed' }
  }
}

describe('guardObjectList', () => {
  it('admin/manager — ответ без изменений', () => {
    const rows = [objectRow()]
    expect(guardObjectList(ev('admin'), rows)).toBe(rows)
    expect(guardObjectList(ev('manager'), rows)).toBe(rows)
  })

  it('не-финансовая роль — денежные поля вырезаны, нефинансовые остались', () => {
    const rows = [objectRow()]
    const result = guardObjectList(ev('foreman'), rows) as any[]

    expect(result).toHaveLength(1)
    const item = result[0]
    for (const key of FINANCE_KEYS) {
      expect(item, `поле ${key} не должно утекать`).not.toHaveProperty(key)
    }
    expect(item).toMatchObject({
      id: 5,
      name: 'Объект',
      status: 'active',
      address: 'ул. Ленина, 1',
      groupName: 'ООО Ромашка'
    })
    expect(item[FINANCE_HIDDEN_FLAG]).toBe(true)

    // исходные строки не мутированы
    expect(rows[0]?.totalIncome).toBe('100000.00')
  })
})

describe('guardObjectRow', () => {
  it('не-финансовая роль: колонки objects вырезаны', () => {
    const item = guardObjectRow(ev('worker'), objectRow()) as any
    expect(item).not.toHaveProperty('totalIncome')
    expect(item).not.toHaveProperty('totalWorks')
    expect(item).not.toHaveProperty('profit')
    expect(item).not.toHaveProperty('totalBalance')
    expect(item.name).toBe('Объект')
  })

  it('null/undefined не ломают', () => {
    expect(guardObjectRow(ev('worker'), null)).toBeNull()
    expect(guardObjectRow(ev('worker'), undefined)).toBeNull()
  })
})

describe('guardObjectFullPayload', () => {
  const payload = {
    id: 5,
    name: 'Объект',
    scope: 'group',
    group: { id: 2, name: 'ООО Ромашка' },
    finances: { totalIncome: 100000, totalWorks: 40000, totalBalance: 55000 },
    materialIncoming: 10000,
    materialOutgoing: 5000,
    materialBalance: 5000,
    budget: [{ id: 1, amount: 120000 }],
    invoices: [{ id: 1, amount: 50000 }],
    acts: [{ id: 1, amount: 20000 }],
    contracts: [{ id: 1 }],
    contract: { id: 1 },
    totals: { totalIncome: 1, invoices: { total: 1 } },
    documentsByObject: [{ object: { id: 5 }, budget: [] }],
    materials: [{ id: 1, name: 'Краска', amount: 3000 }, { id: 2, name: 'Грунт', amount: 1000 }],
    groupObjects: [{ ...objectRow(), finance: { totalIncome: 1, totalBalance: 2 } }]
  }

  it('admin — ответ без изменений', () => {
    expect(guardObjectFullPayload(ev('admin'), payload)).toBe(payload)
  })

  it('не-финансовая роль: финансы/документы вырезаны, объекты и материалы сохранены без сумм', () => {
    const item = guardObjectFullPayload(ev('master'), payload) as any

    for (const key of ['finances', 'budget', 'invoices', 'acts', 'contracts', 'contract', 'totals', 'documentsByObject', 'materialIncoming', 'materialOutgoing', 'materialBalance']) {
      expect(item, key).not.toHaveProperty(key)
    }
    expect(item.name).toBe('Объект')
    expect(item.group).toEqual({ id: 2, name: 'ООО Ромашка' })

    // материалы остались, но без сумм
    expect(item.materials).toHaveLength(2)
    expect(item.materials[0]).toEqual({ id: 1, name: 'Краска' })
    expect(item.materials[0]).not.toHaveProperty('amount')

    // объекты организации — без финансов
    expect(item.groupObjects).toHaveLength(1)
    expect(item.groupObjects[0].name).toBe('Объект')
    expect(item.groupObjects[0]).not.toHaveProperty('totalIncome')
    expect(item.groupObjects[0]).not.toHaveProperty('finance')

    expect(item[FINANCE_HIDDEN_FLAG]).toBe(true)
  })
})

describe('guardGroupContext', () => {
  const ctx = {
    currentObjectId: 5,
    group: { id: 2, name: 'ООО Ромашка' },
    objects: [{ ...objectRow(), finance: { totalIncome: 100, totalBalance: 50 } }],
    totals: { totalIncome: 100, invoices: { total: 1, paid: 1 } }
  }

  it('admin — без изменений', () => {
    expect(guardGroupContext(ev('admin'), ctx)).toBe(ctx)
  })

  it('не-финансовая роль: totals = null, объекты без финансов', () => {
    const item = guardGroupContext(ev('foreman'), ctx) as any
    expect(item.totals).toBeNull()
    expect(item.group).toEqual({ id: 2, name: 'ООО Ромашка' })
    expect(item.objects).toHaveLength(1)
    expect(item.objects[0]).not.toHaveProperty('totalIncome')
    expect(item.objects[0]).not.toHaveProperty('finance')
    expect(item[FINANCE_HIDDEN_FLAG]).toBe(true)
  })
})

describe('материалы / работы / контрагенты', () => {
  it('материалы: amount вырезается только без финроли', () => {
    const rows = [{ id: 1, name: 'Краска', amount: 3000 }]
    expect(guardMaterialList(ev('admin'), rows)).toBe(rows)
    const sanitized = guardMaterialList(ev('worker'), rows) as any[]
    expect(sanitized[0]).toEqual({ id: 1, name: 'Краска' })
    expect((guardMaterialRow(ev('worker'), rows[0]) as any)).not.toHaveProperty('amount')
  })

  it('работы: workerAmount вырезается только без финроли', () => {
    const rows = [{ id: 1, workerAmount: '5000.00', workTypes: 'Плитка' }]
    expect(guardWorkList(ev('manager'), rows)).toBe(rows)
    const sanitized = guardWorkList(ev('worker'), rows) as any[]
    expect(sanitized[0]).toEqual({ id: 1, workTypes: 'Плитка' })
    expect((guardWorkRow(ev('worker'), rows[0]) as any)).not.toHaveProperty('workerAmount')
  })

  it('контрагенты: balance и dailyRate вырезаются только без финроли', () => {
    const rows = [{ id: 1, name: 'Иван', balance: '15000.00', dailyRate: '3000.00', phone: '+7' }]
    expect(guardContractorList(ev('admin'), rows)).toBe(rows)
    const sanitized = guardContractorList(ev('foreman'), rows) as any[]
    expect(sanitized[0]).toEqual({ id: 1, name: 'Иван', phone: '+7' })
    expect((guardContractorRow(ev('foreman'), rows[0]) as any)).not.toHaveProperty('balance')
  })
})
