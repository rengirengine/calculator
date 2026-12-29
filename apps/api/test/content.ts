import type { Content } from '@accountant-calculator/core'

export const content = (name: string, value = '100'): Content => ({
  name,
  client: 'Kaya Ltd',
  tape: {
    lines: [
      {
        kind: 'amount',
        sign: 'add',
        factors: [{ operator: 'multiply', value, percent: false }],
        note: 'Rent',
      },
    ],
    decimals: 2,
    rounding: 'half-up',
  },
  updatedAt: '2026-12-27T12:00:00.000Z',
})
