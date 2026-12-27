import type { components } from '@/api/generated/schema'

export type Day = Required<components['schemas']['DailyEarnings']>
export type Measure = 'net' | 'commission'

export const RANGES = [7, 30] as const
export const DAYS_NEEDED = 60

export const total = (days: Day[], key: keyof Omit<Day, 'date'>) =>
  days.reduce((sum, day) => sum + day[key], 0)

export function changeFrom(previous: number, current: number): string | null {
  if (previous <= 0) return null
  const percent = ((current - previous) / previous) * 100
  return `${percent >= 0 ? '+' : '−'}${Math.abs(percent).toFixed(0)}%`
}

export function axisTop(highest: number): number {
  if (highest <= 0) return 1
  const unit = 10 ** Math.floor(Math.log10(highest))
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((step) => step * unit)
    .find((top) => top >= highest)!
}
