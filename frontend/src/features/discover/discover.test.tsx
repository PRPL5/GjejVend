import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { HomePage } from './HomePage'
import { LotPage } from './LotPage'
import { MapPage } from './MapPage'

vi.mock('@/features/search/LotMap', () => ({ LotMap: () => null, MapTiles: () => null }))

afterEach(() => vi.unstubAllGlobals())

const hit = (id: string, name: string, free: number, price: number) => ({
  locationId: id,
  name,
  addressLine: 'Rr. Agim Ramadani',
  neighbourhood: 'Qendra',
  latitude: 42.66,
  longitude: 21.16,
  distanceMeters: 400,
  parkingType: 'OutdoorLot',
  hourlyRate: price,
  currency: 'EUR',
  isOpen: true,
  freeCapacity: free,
  ratingCount: 0,
})

const lots = [hit('a', 'Parking Qendra', 12, 1), hit('b', 'Garazha Dardania', 0, 0.8)]

test('home lists published car parks and the free spots right now', async () => {
  mockApi((request) => (route(request, 'GET', '/api/search') ? json(paged(lots)) : undefined))
  renderWithProviders(<HomePage />)

  expect(screen.getByRole('heading', { level: 1, name: /Gjej vend/ })).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'Parking Qendra' })).toHaveAttribute(
    'href',
    '/parking/a',
  )
  expect(screen.getByText('12 vende të lira tani')).toBeInTheDocument()
})

test('home leaves closed car parks out of the free spots right now', async () => {
  const closed = { ...hit('c', 'Parkingu Mati 1', 20, 0.5), isOpen: false }
  mockApi((request) =>
    route(request, 'GET', '/api/search') ? json(paged([...lots, closed])) : undefined,
  )
  renderWithProviders(<HomePage />)

  expect(await screen.findByText('12 vende të lira tani')).toBeInTheDocument()
})

test('home says so when no car park is published', async () => {
  mockApi((request) => (route(request, 'GET', '/api/search') ? json(paged([])) : undefined))
  renderWithProviders(<HomePage />)

  expect(await screen.findByText('Ende nuk ka parkingje të publikuara.')).toBeInTheDocument()
})

test('the map filter hides full car parks', async () => {
  mockApi((request) => (route(request, 'GET', '/api/search') ? json(paged(lots)) : undefined))
  renderWithProviders(<MapPage />, '/map')

  expect(await screen.findByText('Garazha Dardania')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ka vend' }))
  expect(screen.queryByText('Garazha Dardania')).not.toBeInTheDocument()
  expect(screen.getByText('Parking Qendra')).toBeInTheDocument()
})

test('a car park page offers booking for the chosen time', async () => {
  mockApi((request) => {
    if (route(request, 'GET', '/api/search')) return json(paged(lots))
    if (route(request, 'GET', '/api/listings/a/photos')) return json([])
    if (route(request, 'GET', '/api/listings/a/quote'))
      return json({ currency: 'EUR', minutes: 120, totalAmount: 2 })
    if (route(request, 'GET', '/api/listings/a/availability'))
      return json({ locationId: 'a', isOpen: true, freeCapacity: 12, isAvailable: true })
    return undefined
  })
  const { Routes, Route } = await import('react-router-dom')
  renderWithProviders(
    <Routes>
      <Route path="/parking/:locationId" element={<LotPage />} />
    </Routes>,
    '/parking/a?from=2026-12-06T10:00:00.000Z&to=2026-12-06T12:00:00.000Z',
  )

  expect(await screen.findByRole('heading', { name: 'Parking Qendra' })).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'Rezervo' })).toHaveAttribute(
    'href',
    '/checkout/a?from=2026-12-06T10%3A00%3A00.000Z&to=2026-12-06T12%3A00%3A00.000Z',
  )
})

test('the price bar shows only while the booking card is out of view and leads to it', async () => {
  let report: (visible: boolean) => void = () => {}
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        report = (isIntersecting) => callback([{ isIntersecting }])
      }
      observe() {}
      disconnect() {}
    },
  )
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  mockApi((request) => (route(request, 'GET', '/api/search') ? json(paged(lots)) : undefined))
  const { Routes, Route } = await import('react-router-dom')
  renderWithProviders(
    <Routes>
      <Route path="/parking/:locationId" element={<LotPage />} />
    </Routes>,
    '/parking/a',
  )
  await screen.findByRole('heading', { name: 'Parking Qendra' })
  const bar = screen.getByRole('region', { name: 'Rezervo', hidden: true })
  expect(bar).toHaveAttribute('inert')

  act(() => report(false))
  expect(bar).not.toHaveAttribute('inert')
  expect(bar).toHaveTextContent('1,00 €')
  await userEvent.click(within(bar).getByRole('button', { name: 'Rezervo' }))
  expect(scroll).toHaveBeenCalled()

  act(() => report(true))
  expect(bar).toHaveAttribute('inert')
})
