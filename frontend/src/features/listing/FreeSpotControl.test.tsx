import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { useCitySearch } from '@/features/search/api'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { FreeSpotControl } from './FreeSpotControl'

afterEach(() => vi.unstubAllGlobals())

const lot = {
  id: 'l1',
  name: 'Parking Qendra',
  inventoryMode: 'Capacity',
  totalCapacity: 12,
  listingStatus: 'Published',
}

function MapProbe() {
  const search = useCitySearch()
  return <p>map: {search.data?.[0]?.freeCapacity ?? '…'}</p>
}

function ownerApi(lots: object[], occupied = { value: 0 }) {
  return mockApi(async (request) => {
    if (route(request, 'GET', '/api/listings/mine')) return json(paged(lots))
    if (route(request, 'GET', '/api/listings/l1/occupancy'))
      return json({
        locationId: 'l1',
        totalCapacity: 12,
        offlineOccupied: occupied.value,
        availableOnline: 12 - occupied.value,
      })
    if (route(request, 'PATCH', '/api/listings/l1/occupancy')) {
      occupied.value = ((await request.json()) as { offlineOccupied: number }).offlineOccupied
      return json({
        locationId: 'l1',
        totalCapacity: 12,
        offlineOccupied: occupied.value,
        availableOnline: 12 - occupied.value,
      })
    }
    if (route(request, 'GET', '/api/search'))
      return json(
        paged([{ locationId: 'l1', name: 'Parking Qendra', freeCapacity: 12 - occupied.value }]),
      )
    return json({ title: 'Not mocked' }, 404)
  })
}

test('a car driving in lowers the free spots and the map follows', async () => {
  const calls = ownerApi([lot])
  renderWithProviders(
    <>
      <FreeSpotControl />
      <MapProbe />
    </>,
  )
  expect(await screen.findByText('12 nga 12 të lira')).toBeInTheDocument()
  expect(await screen.findByText('map: 12')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: /Hyri një makinë te Parking Qendra/ }))

  expect(await screen.findByText('11 nga 12 të lira')).toBeInTheDocument()
  expect(await screen.findByText('map: 11')).toBeInTheDocument()
  const patch = calls.find((call) => call.method === 'PATCH')!
  expect(await patch.json()).toEqual({ offlineOccupied: 1 })
})

test('a car leaving gives the spot back, and + stops at the total', async () => {
  const occupied = { value: 1 }
  ownerApi([lot], occupied)
  renderWithProviders(<FreeSpotControl />)

  const carOut = await screen.findByRole('button', { name: /Doli një makinë nga Parking Qendra/ })
  await userEvent.click(carOut)

  await waitFor(() => expect(screen.getByText('12 nga 12 të lira')).toBeInTheDocument())
  expect(occupied.value).toBe(0)
  expect(carOut).toBeDisabled()
})

test('a full car park says Full and cannot go below zero', async () => {
  ownerApi([lot], { value: 12 })
  renderWithProviders(<FreeSpotControl />)

  expect(await screen.findByText('Plot')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Hyri një makinë/ })).toBeDisabled()
})

test('a car park with named spots links to its spots instead', async () => {
  ownerApi([{ ...lot, inventoryMode: 'Spaces' }])
  renderWithProviders(<FreeSpotControl />)

  expect(await screen.findByRole('link', { name: 'Ndrysho vendet' })).toHaveAttribute(
    'href',
    '/owner/listings/l1',
  )
})

test('suspended car parks and owners without car parks show no control', async () => {
  ownerApi([{ ...lot, listingStatus: 'Suspended' }])
  const { container } = renderWithProviders(<FreeSpotControl />)

  await waitFor(() => expect(container.querySelector('[role="status"]')).toBeNull())
  expect(screen.queryByText('Vendet e lira tani')).not.toBeInTheDocument()
})

test('quick taps count every car without waiting for the server', async () => {
  const occupied = { value: 0 }
  const calls = ownerApi([lot], occupied)
  renderWithProviders(<FreeSpotControl />)

  const carIn = await screen.findByRole('button', { name: /Hyri një makinë te Parking Qendra/ })
  await userEvent.tripleClick(carIn)

  expect(screen.getByText('9 nga 12 të lira')).toBeInTheDocument()
  await waitFor(() => expect(occupied.value).toBe(3))
  const sent = calls.filter((call) => call.method === 'PATCH').map((call) => call.json())
  expect(await Promise.all(sent)).toEqual([1, 2, 3].map((offlineOccupied) => ({ offlineOccupied })))
})
