import { renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import { readDateParam, useFormat } from './format'

const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 30).toISOString()

test('times use the 24-hour clock', () => {
  const { result } = renderHook(() => useFormat())

  expect(result.current.time(at(28, 17))).toBe('17:30')
})

test('a stay that ends on another day shows that day', () => {
  const { result } = renderHook(() => useFormat())

  expect(result.current.period(at(28, 10), at(28, 12))).toBe(
    `${result.current.dateTime(at(28, 10))} – 12:30`,
  )
  expect(result.current.period(at(28, 10), at(29, 10))).toBe(
    `${result.current.dateTime(at(28, 10))} – ${result.current.dateTime(at(29, 10))}`,
  )
})

test('a date in a link is used only when it is a real date', () => {
  const params = new URLSearchParams({ from: '2026-12-28T10:00:00.000Z', to: 'abc' })

  expect(readDateParam(params, 'from')).toBe('2026-12-28T10:00:00.000Z')
  expect(readDateParam(params, 'to')).toBeUndefined()
  expect(readDateParam(params, 'missing')).toBeUndefined()
})
