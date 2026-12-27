import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { MapPage } from '@/features/discover/MapPage'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { pinStatus, searchableArea, type Bounds, type Point, type SearchHit } from './api'
import { readFilters } from './MapFilters'

vi.mock('./LotMap', () => ({
  MapTiles: () => null,
  LotMap: ({
    hits,
    onSelect,
    onMove,
    onPoint,
    me,
  }: {
    hits: SearchHit[]
    onSelect?: (hit: SearchHit) => void
    onMove?: (bounds: Bounds) => void
    onPoint?: (hit?: SearchHit) => void
    me?: Point
  }) => (
    <div>
      {me ? <p>dot at {me.join(', ')}</p> : null}
      {hits.map((hit) => (
        <button
          key={hit.locationId}
          type="button"
          onClick={() => onSelect?.(hit)}
          onMouseEnter={() => onPoint?.(hit)}
          onMouseLeave={() => onPoint?.()}
        >
          pin {hit.name}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onMove?.({ minLat: 42.65, minLng: 21.15, maxLat: 42.67, maxLng: 21.18 })}
      >
        move map
      </button>
    </div>
  ),
}))

afterEach(() => vi.unstubAllGlobals())

const hit = (id: string, name: string, free: number) => ({
  locationId: id,
  name,
  addressLine: 'Rr. Agim Ramadani',
  neighbourhood: 'Qendra',
  latitude: 42.66,
  longitude: 21.16,
  distanceMeters: 400,
  parkingType: 'OutdoorLot',
  hourlyRate: 1,
  currency: 'EUR',
  isOpen: true,
  freeCapacity: free,
  ratingCount: 0,
})

function LotStub() {
  const location = useLocation()
  return <p>lot page {location.pathname + location.search}</p>
}

function renderMap(path = '/map') {
  return renderWithProviders(
    <Routes>
      <Route path="/map" element={<MapPage />} />
      <Route path="/parking/:locationId" element={<LotStub />} />
    </Routes>,
    path,
  )
}

test('moving the map searches the visible area', async () => {
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/api/search')) return json(paged([hit('a', 'Parking Qendra', 12)]))
    if (route(request, 'GET', '/api/search/area'))
      return json(paged([hit('c', 'Parking Arbëria', 4)]))
    return undefined
  })
  renderMap()

  expect(await screen.findByText('Parking Qendra')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'move map' }))

  expect(await screen.findByText('Parking Arbëria')).toBeInTheDocument()
  expect(screen.queryByText('Parking Qendra')).not.toBeInTheDocument()
  const area = new URL(calls.find((c) => c.url.includes('/api/search/area'))!.url)
  expect(area.searchParams.get('MinLat')).toBe('42.65')
  expect(area.searchParams.get('MaxLng')).toBe('21.18')
})

test('without a chosen time the search asks for the spots free right now', async () => {
  const calls = mockApi((request) =>
    route(request, 'GET', '/api/search')
      ? json(paged([hit('a', 'Parking Qendra', 12)]))
      : undefined,
  )
  const before = Date.now()
  renderMap()
  await screen.findByText('Parking Qendra')

  const { searchParams } = new URL(calls[0]!.url)
  const from = new Date(searchParams.get('From')!).getTime()
  expect(from).toBeGreaterThanOrEqual(before)
  expect(from).toBeLessThanOrEqual(Date.now())
  expect(new Date(searchParams.get('To')!).getTime()).toBeGreaterThan(from)
})

test('tapping a pin opens the parking page with the chosen time', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/search')
      ? json(paged([hit('a', 'Parking Qendra', 12)]))
      : undefined,
  )
  renderMap('/map?from=2026-12-10T10:00:00.000Z&to=2026-12-10T12:00:00.000Z')

  await userEvent.click(await screen.findByRole('button', { name: 'pin Parking Qendra' }))

  expect(
    screen.getByText(
      'lot page /parking/a?from=2026-12-10T10%3A00%3A00.000Z&to=2026-12-10T12%3A00%3A00.000Z',
    ),
  ).toBeInTheDocument()
})

test('vehicle type and max price are sent to the search', async () => {
  const calls = mockApi((request) =>
    route(request, 'GET', '/api/search')
      ? json(paged([hit('a', 'Parking Qendra', 12)]))
      : undefined,
  )
  renderMap()
  await screen.findByText('Parking Qendra')

  await userEvent.selectOptions(screen.getByLabelText('Automjeti'), 'Van')
  await userEvent.selectOptions(screen.getByLabelText('Çmimi maks. / orë'), '2')

  await waitFor(() => {
    const last = new URL(calls.at(-1)!.url)
    expect(last.searchParams.get('VehicleType')).toBe('Van')
    expect(last.searchParams.get('MaxPrice')).toBe('2')
  })
})

test('picking a duration searches that time window from the next quarter hour', async () => {
  const calls = mockApi((request) =>
    route(request, 'GET', '/api/search')
      ? json(paged([hit('a', 'Parking Qendra', 12)]))
      : undefined,
  )
  renderMap()
  await screen.findByText('Parking Qendra')

  await userEvent.selectOptions(screen.getByLabelText('Sa gjatë'), '3')

  await waitFor(() => {
    const last = new URL(calls.at(-1)!.url)
    const from = new Date(last.searchParams.get('From')!)
    const to = new Date(last.searchParams.get('To')!)
    expect(to.getTime() - from.getTime()).toBe(3 * 3_600_000)
    expect(from.getMinutes() % 15).toBe(0)
  })
})

test('an area wider than the API allows falls back to the city search', () => {
  expect(
    searchableArea({ minLat: 42.65, minLng: 21.15, maxLat: 42.67, maxLng: 21.18 }),
  ).toBeDefined()
  expect(searchableArea({ minLat: 42.3, minLng: 20.7, maxLat: 43.0, maxLng: 21.6 })).toBeUndefined()
  expect(searchableArea(undefined)).toBeUndefined()
})

test('unknown filter values in the address are ignored', () => {
  const filters = readFilters(new URLSearchParams('vehicle=Tank&maxPrice=abc'))
  expect(filters.vehicleType).toBeUndefined()
  expect(filters.maxPrice).toBeUndefined()
})

test('a closed car park is not shown as available on the map', () => {
  const hit = { locationId: 'a', freeCapacity: 20 } as SearchHit

  expect(pinStatus({ ...hit, isOpen: true })).toBe('avail')
  expect(pinStatus({ ...hit, isOpen: false })).toBe('full')
})

const near = { ...hit('near', 'Afër qendrës', 5), latitude: 42.662, longitude: 21.165 }
const far = { ...hit('far', 'Veternik', 5), latitude: 42.63, longitude: 21.155 }
const searchBoth = (request: Request) =>
  route(request, 'GET', '/api/search') || route(request, 'GET', '/api/search/area')
    ? json(paged([near, far]))
    : undefined
const listed = () => screen.getAllByRole('link').map((link) => link.textContent)

function locateAt(latitude: number, longitude: number) {
  const clearWatch = vi.fn()
  vi.stubGlobal('navigator', {
    ...navigator,
    geolocation: {
      clearWatch,
      watchPosition: (found: PositionCallback) => {
        found({ coords: { latitude, longitude } } as GeolocationPosition)
        return 7
      },
    },
  })
  return clearWatch
}

test('the driver sees their own dot and the nearest car park to them first', async () => {
  const clearWatch = locateAt(42.631, 21.155)
  mockApi(searchBoth)
  const { unmount } = renderMap()

  expect(await screen.findByText('dot at 42.631, 21.155')).toBeInTheDocument()
  await screen.findByText('Veternik')
  expect(listed()[0]).toContain('Veternik')
  expect(listed()[0]).toContain('0.1 km nga ti')
  expect(listed()[1]).toContain('Afër qendrës')

  unmount()
  expect(clearWatch).toHaveBeenCalledWith(7)
})

test('without a location distances stay from the centre, also after moving the map', async () => {
  mockApi(searchBoth)
  renderMap()

  await screen.findByText('Veternik')
  expect(listed()[0]).toContain('0.1 km nga qendra')
  await userEvent.click(screen.getByRole('button', { name: 'move map' }))

  await waitFor(() => expect(listed()[1]).toContain('3.8 km nga qendra'))
  expect(screen.queryByText(/dot at/)).not.toBeInTheDocument()
})

test('resting on a pin marks its row and brings it into view, passing over it does not', async () => {
  const reveal = vi.fn()
  Element.prototype.scrollIntoView = reveal
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  mockApi(searchBoth)
  renderMap()
  const row = (await screen.findByRole('link', { name: /Veternik/ })).closest('li')!
  const pin = screen.getByRole('button', { name: 'pin Veternik' })

  fireEvent.mouseEnter(pin)
  fireEvent.mouseLeave(pin)
  await new Promise((done) => setTimeout(done, 150))
  expect(reveal).not.toHaveBeenCalled()

  await userEvent.hover(pin)
  await waitFor(() => expect(reveal).toHaveBeenCalledWith({ block: 'nearest' }))
  expect(reveal.mock.contexts[0]).toBe(row)
  expect(within(row).getByRole('link')).toHaveClass('border-ink')
})

test('tapping the handle raises the list, lowers it out of the way and brings it back', async () => {
  mockApi(searchBoth)
  renderMap()
  await screen.findByRole('link', { name: /Veternik/ })
  const panel = screen.getByRole('main')
  const list = screen.getByRole('list').parentElement!
  const heightAfter = async (name: string) => {
    await userEvent.click(screen.getByRole('button', { name }))
    return panel.style.getPropertyValue('--sheet')
  }
  const half = panel.style.getPropertyValue('--sheet')

  expect(half).toBe('46%')
  expect(await heightAfter('Zgjero listën')).toBe('calc(100% - 5.5rem)')
  expect(list).not.toHaveClass('max-lg:invisible')
  expect(await heightAfter('Ul listën')).toBe('5.5rem')
  expect(list).toHaveClass('max-lg:invisible')
  expect(await heightAfter('Hap listën')).toBe(half)
  expect(list).not.toHaveClass('max-lg:invisible')
})
