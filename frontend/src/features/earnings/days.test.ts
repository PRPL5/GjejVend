import { expect, test } from 'vitest'
import { axisTop, changeFrom } from './days'

test('the axis ends on a round number just above the highest day', () => {
  expect([0, 0.8, 4.4, 25.8, 101].map(axisTop)).toEqual([1, 0.8, 5, 30, 150])
})

test('the change is a signed percentage, and missing without an earlier period', () => {
  expect(changeFrom(50, 60)).toBe('+20%')
  expect(changeFrom(50, 40)).toBe('−20%')
  expect(changeFrom(0, 40)).toBeNull()
})
