import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { fromWeek, toWeek } from './edit/HoursSection'
import { LotEditPage } from './LotEditPage'
import { currentRate, photoPath } from './lotsApi'
import { MyLotsPage } from './MyLotsPage'
import { OpeningHours } from './OpeningHours'

afterEach(() => vi.unstubAllGlobals())

const lot = {
  id: 'l1',
  name: 'Parking Qendra',
  addressLine: 'Rr. Agim Ramadani 1',
  neighbourhood: 'Qendra',
  latitude: 42.66,
  longitude: 21.16,
  parkingType: 'OutdoorLot',
  inventoryMode: 'Capacity',
  totalCapacity: 12,
  listingStatus: 'Published',
  verificationStatus: 'Verified',
}

const week = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
  weekday,
  opensAt: '07:00',
  closesAt: '22:00',
}))

function editApi(save?: (request: Request) => Response | Promise<Response> | undefined) {
  return mockApi((request) => {
    const saved = save?.(request)
    if (saved) return saved
    if (route(request, 'GET', '/api/listings/l1')) return json(lot)
    if (route(request, 'GET', '/api/listings/l1/review'))
      return json({ locationId: 'l1', listingStatus: 'Published' })
    if (route(request, 'GET', '/api/listings/l1/rates'))
      return json(
        paged([{ id: 'r1', hourlyRate: 1, currency: 'EUR', validFrom: '2026-01-01T00:00:00Z' }]),
      )
    if (route(request, 'GET', '/api/listings/l1/hours')) return json(week)
    if (route(request, 'GET', '/api/listings/l1/overrides')) return json(paged([]))
    if (route(request, 'GET', '/api/amenities')) return json([{ code: 'cctv', name: 'CCTV' }])
    if (route(request, 'GET', '/api/listings/l1/features'))
      return json({ amenities: [], vehicleTypes: [] })
    if (route(request, 'GET', '/api/listings/l1/photos')) return json([])
    return undefined
  })
}

function renderEdit() {
  return renderWithProviders(
    <Routes>
      <Route path="/owner/listings/:locationId" element={<LotEditPage />} />
    </Routes>,
    '/owner/listings/l1',
  )
}

test('my lots lists each car park with its status in words', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/mine')
      ? json(
          paged([lot, { ...lot, id: 'l2', name: 'Garazha Dardania', listingStatus: 'Suspended' }]),
        )
      : undefined,
  )
  renderWithProviders(<MyLotsPage />)

  expect(await screen.findByRole('link', { name: /Parking Qendra/ })).toHaveAttribute(
    'href',
    '/owner/listings/l1',
  )
  expect(screen.getByText('I publikuar')).toBeInTheDocument()
  expect(screen.getByText('I pezulluar')).toBeInTheDocument()
})

test('a removed owner is told why the car parks are gone', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/mine')
      ? json({ code: 'owner_access_removed', title: 'Removed' }, 403)
      : undefined,
  )
  renderWithProviders(<MyLotsPage />)

  expect(await screen.findByRole('alert')).toHaveTextContent('Qasja jote si pronar është hequr.')
})

test('a car park in review explains the verification', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/mine')
      ? json(paged([{ ...lot, listingStatus: 'PendingReview' }]))
      : undefined,
  )
  renderWithProviders(<MyLotsPage />)

  expect(await screen.findByText(/Parkingu po verifikohet/)).toBeInTheDocument()
})

test('my lots without any car park points to the wizard', async () => {
  mockApi((request) => (route(request, 'GET', '/api/listings/mine') ? json(paged([])) : undefined))
  renderWithProviders(<MyLotsPage />)

  expect(await screen.findByText(/Ende nuk ke asnjë parking/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Shto parking/ })).toHaveAttribute(
    'href',
    '/owner/listings/new',
  )
})

test('an owner changes the hourly price of a published car park', async () => {
  const calls = editApi((request) =>
    route(request, 'POST', '/api/listings/l1/rates') ? json({ id: 'r2' }, 201) : undefined,
  )
  renderEdit()
  const price = (await screen.findByRole('heading', { name: 'Çmimi' })).closest('section')!

  await userEvent.type(within(price).getByLabelText('Çmimi i ri për orë (€)'), '1.5')
  await userEvent.click(within(price).getByRole('button', { name: 'Vendos çmimin' }))

  expect(await screen.findByText('U ruajt.')).toBeInTheDocument()
  const post = calls.find((call) => call.method === 'POST')!
  expect(await post.json()).toEqual({ hourlyRate: 1.5, dailyRate: null })
})

test('closing Sunday saves only Monday to Saturday', async () => {
  const calls = editApi((request) =>
    route(request, 'PUT', '/api/listings/l1/hours') ? json(week.slice(0, 6)) : undefined,
  )
  renderEdit()
  const hours = (await screen.findByRole('heading', { name: 'Orari javor' })).closest('section')!
  const sunday = within(hours).getByText('E diel').closest('li')!

  await userEvent.click(within(sunday).getByRole('checkbox', { name: 'E diel, Hapur' }))
  await userEvent.click(within(hours).getByRole('button', { name: 'Ruaj' }))

  await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true))
  const put = calls.find((call) => call.method === 'PUT')!
  const days = (await put.json()) as { weekday: number }[]
  expect(days.map((day) => day.weekday)).toEqual([1, 2, 3, 4, 5, 6])
})

test('a lot that is not yours shows a message instead of the form', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/l1') ? json({ title: 'Forbidden' }, 403) : undefined,
  )
  renderEdit()

  expect(await screen.findByText(/nuk u gjet ose nuk është yti/)).toBeInTheDocument()
})

test('the parking page shows Sunday as closed', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/l1/hours') ? json(week.slice(0, 6)) : undefined,
  )
  renderWithProviders(<OpeningHours locationId="l1" today={new Date('2026-12-07T10:00:00')} />)

  const sunday = await screen.findByText('E diel')
  expect(sunday.nextElementSibling).toHaveTextContent('Mbyllur')
  expect(screen.getByText('E hënë')).toHaveClass('font-bold')
})

test('the week form keeps closed days out and puts missing days back as closed', () => {
  const form = toWeek(week.slice(0, 6))
  expect(form[6]).toMatchObject({ weekday: 7, open: false })
  expect(fromWeek(form).map((day) => day.weekday)).toEqual([1, 2, 3, 4, 5, 6])
})

test('the current price is the newest one that has started', () => {
  const now = new Date('2026-12-06T12:00:00Z')
  const rates = [
    {
      id: 'old',
      hourlyRate: 1,
      validFrom: '2026-01-01T00:00:00Z',
      validTo: '2026-12-01T00:00:00Z',
    },
    { id: 'now', hourlyRate: 1.5, validFrom: '2026-12-01T00:00:00Z' },
    { id: 'later', hourlyRate: 2, validFrom: '2027-01-01T00:00:00Z' },
  ]
  expect(currentRate(rates, now)?.id).toBe('now')
})

test('a photo goes under the lot folder with an accepted extension', () => {
  const file = new File(['x'], 'IMG 01.JPG', { type: 'image/jpeg' })
  expect(photoPath('l1', file, 'abc')).toBe('l1/abc.jpg')
  expect(() => photoPath('l1', new File(['x'], 'a.gif', { type: 'image/gif' }))).toThrow()
})

test('a driver without a provider profile is invited to add a first car park', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/mine')
      ? json({ detail: 'Create your provider profile before listing a lot.' }, 403)
      : undefined,
  )
  renderWithProviders(<MyLotsPage />)

  expect(await screen.findByText(/Ende nuk ke asnjë parking/)).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a car park with bookings explains why it cannot be deleted', async () => {
  const calls = editApi((request) =>
    route(request, 'DELETE', '/api/listings/l1')
      ? json({ title: 'Busy', code: 'lot_has_open_bookings' }, 409)
      : undefined,
  )
  renderEdit()

  await userEvent.click(await screen.findByRole('button', { name: 'Fshi parkingun' }))
  expect(calls.some((r) => r.method === 'DELETE')).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Po, fshije' }))

  expect(await screen.findByText(/ka ende rezervime aktuale/)).toBeInTheDocument()
})

test('a deleted car park leaves the list at once and returns if the server refuses', async () => {
  let refuse: (response: Response) => void = () => {}
  editApi((request) => {
    if (route(request, 'GET', '/api/listings/mine')) return json(paged([lot]))
    if (route(request, 'DELETE', '/api/listings/l1'))
      return new Promise<Response>((resolve) => (refuse = resolve))
    return undefined
  })
  renderWithProviders(
    <Routes>
      <Route path="/owner/listings/:locationId" element={<LotEditPage />} />
      <Route path="/owner/listings" element={<MyLotsPage />} />
    </Routes>,
    '/owner/listings/l1',
  )

  await userEvent.click(await screen.findByRole('button', { name: 'Fshi parkingun' }))
  await userEvent.click(screen.getByRole('button', { name: 'Po, fshije' }))
  expect(await screen.findByText(/Ende nuk ke asnjë parking/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Parking Qendra/ })).not.toBeInTheDocument()

  refuse(json({ title: 'Busy', code: 'lot_has_open_bookings' }, 409))
  expect(await screen.findByRole('alert')).toHaveTextContent(/ka ende rezervime aktuale/)
  expect(await screen.findByRole('link', { name: /Parking Qendra/ })).toBeInTheDocument()
})
