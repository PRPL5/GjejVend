import { screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { nearbyNeighbourhoods, type SearchHit } from '@/features/search/api'
import { NeighbourhoodPage } from './NeighbourhoodPage'
import { OwnersPage } from './OwnersPage'

vi.mock('@/features/search/LotMap', () => ({ LotMap: () => null, MapTiles: () => null }))

afterEach(() => vi.unstubAllGlobals())

const hit = (id: string, neighbourhood: string, latitude: number, free: number) =>
  ({
    locationId: id,
    name: `Parking ${id}`,
    addressLine: 'Rr. Agim Ramadani',
    neighbourhood,
    latitude,
    longitude: 21.16,
    parkingType: 'OutdoorLot',
    hourlyRate: 1,
    currency: 'EUR',
    isOpen: true,
    freeCapacity: free,
    ratingCount: 0,
  }) as SearchHit

const lots = [
  hit('a', 'Qendra', 42.66, 5),
  hit('b', 'Dardania', 42.65, 3),
  hit('c', 'Dardania', 42.651, 2),
  hit('d', 'Sunny Hill', 42.69, 1),
  hit('e', 'Arbëria', 42.67, 4),
]

test('nearby neighbourhoods are the closest others, nearest first', () => {
  expect(nearbyNeighbourhoods(lots, 'Qendra', 2).map((hood) => hood.name)).toEqual([
    'Dardania',
    'Arbëria',
  ])
  expect(nearbyNeighbourhoods(lots, 'Nowhere')).toEqual([])
})

test('a neighbourhood page links to the nearby neighbourhoods', async () => {
  mockApi((request) => (route(request, 'GET', '/api/search') ? json(paged(lots)) : undefined))
  renderWithProviders(
    <Routes>
      <Route path="/neighbourhood/:name" element={<NeighbourhoodPage />} />
    </Routes>,
    '/neighbourhood/Qendra',
  )

  expect(await screen.findByRole('heading', { name: 'Lagjet afër' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Dardania/ })).toHaveAttribute(
    'href',
    '/neighbourhood/Dardania',
  )
  expect(screen.getByText('2 parkingje')).toBeInTheDocument()
})

test('the owners page offers a visit from the team and starts the wizard', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/fees') ? json({ commissionRate: 0.1 }) : undefined,
  )
  renderWithProviders(<OwnersPage />)

  expect(screen.getByRole('heading', { name: 'Ne vijmë te ti.' })).toBeInTheDocument()
  expect(await screen.findByText(/10%/)).toBeInTheDocument()
  for (const link of screen.getAllByRole('link', { name: 'Listo parkingun' }))
    expect(link).toHaveAttribute('href', '/owner/listings/new')
})
