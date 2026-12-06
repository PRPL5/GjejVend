import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, route } from '@/test-utils'
import { useCreateListing, type ListingDraft } from './api'

afterEach(() => vi.unstubAllGlobals())

const draft: ListingDraft = {
  providerType: 'Individual',
  providerName: 'Arben',
  contactPhone: '044123456',
  name: 'Parking Qendra',
  parkingType: 'OutdoorLot',
  totalCapacity: 12,
  addressLine: 'Rr. Agim Ramadani 1',
  neighbourhood: 'Qendra',
  latitude: 42.66,
  longitude: 21.16,
  arrivalInstructions: '',
  hourlyRate: 1,
  dailyRate: null,
  opensAt: '07:00',
  closesAt: '22:00',
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

test('creates the owner profile, the car park, its price and its hours', async () => {
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/api/providers/me')) return json({ title: 'Not found' }, 404)
    if (route(request, 'POST', '/api/providers')) return json({ id: 'p1' }, 201)
    if (route(request, 'POST', '/api/listings')) return json({ id: 'l1' }, 201)
    if (route(request, 'POST', '/api/listings/l1/rates')) return json({ id: 'r1' }, 201)
    if (route(request, 'PUT', '/api/listings/l1/hours')) return json([])
    return undefined
  })
  const { result } = renderHook(() => useCreateListing(), { wrapper })

  result.current.mutate(draft)

  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(calls.map((call) => `${call.method} ${new URL(call.url).pathname}`)).toEqual([
    'GET /api/providers/me',
    'POST /api/providers',
    'POST /api/listings',
    'POST /api/listings/l1/rates',
    'PUT /api/listings/l1/hours',
  ])
  const hours = (await calls[4]?.json()) as { weekday: number }[]
  expect(hours.map((day) => day.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7])
})

test('skips creating a profile the owner already has', async () => {
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/api/providers/me')) return json({ id: 'p1' })
    if (route(request, 'POST', '/api/listings')) return json({ id: 'l1' }, 201)
    if (route(request, 'POST', '/api/listings/l1/rates')) return json({ id: 'r1' }, 201)
    if (route(request, 'PUT', '/api/listings/l1/hours')) return json([])
    return undefined
  })
  const { result } = renderHook(() => useCreateListing(), { wrapper })

  result.current.mutate(draft)

  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(calls.some((call) => call.method === 'POST' && call.url.endsWith('/api/providers'))).toBe(
    false,
  )
})
