import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { BookingCard, initialStay, nextQuarter } from './BookingCard'
import { LotArrival, LotReviews } from './LotAbout'

afterEach(() => vi.unstubAllGlobals())

const search = new URLSearchParams('from=2026-12-07T08:00:00.000Z&to=2026-12-07T10:00:00.000Z')

function lotApi() {
  return mockApi((request) => {
    const url = new URL(request.url)
    const hours =
      (new Date(url.searchParams.get('to') ?? '').getTime() -
        new Date(url.searchParams.get('from') ?? '').getTime()) /
      3_600_000
    if (route(request, 'GET', '/api/listings/l1/quote'))
      return json({ currency: 'EUR', minutes: hours * 60, totalAmount: hours })
    if (route(request, 'GET', '/api/listings/l1/availability'))
      return json({
        locationId: 'l1',
        isOpen: hours < 12,
        freeCapacity: hours >= 4 ? 0 : 7,
        isAvailable: hours < 4,
      })
    return undefined
  })
}

test('choosing a time shows the price and free spots, and Book opens checkout for that time', async () => {
  lotApi()
  renderWithProviders(<BookingCard locationId="l1" hourlyPrice="€1.00" params={search} />)

  expect(await screen.findByText('7 vende të lira në këtë kohë')).toBeInTheDocument()
  expect(screen.getByText(/^(€\s?2[.,]00|2[.,]00\s?€)$/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Rezervo' })).toHaveAttribute(
    'href',
    '/checkout/l1?from=2026-12-07T08%3A00%3A00.000Z&to=2026-12-07T10%3A00%3A00.000Z',
  )

  await userEvent.selectOptions(screen.getByLabelText('Sa gjatë?'), '3')

  expect(await screen.findByText(/^(€\s?3[.,]00|3[.,]00\s?€)$/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Rezervo' })).toHaveAttribute(
    'href',
    '/checkout/l1?from=2026-12-07T08%3A00%3A00.000Z&to=2026-12-07T11%3A00%3A00.000Z',
  )
})

test('a full or closed time cannot be booked', async () => {
  lotApi()
  renderWithProviders(<BookingCard locationId="l1" hourlyPrice="€1.00" params={search} />)
  await screen.findByRole('link', { name: 'Rezervo' })

  await userEvent.selectOptions(screen.getByLabelText('Sa gjatë?'), '4')
  expect(await screen.findByText('Plot në këtë kohë')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Rezervo' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Shiko parkingjet afër' }).getAttribute('href')).toMatch(
    /^\/map\?from=/,
  )

  await userEvent.selectOptions(screen.getByLabelText('Sa gjatë?'), '12')
  expect(await screen.findByText('Mbyllur në këtë kohë')).toBeInTheDocument()
  expect(screen.getByText('Zgjidh një kohë tjetër')).toBeInTheDocument()
})

test('without a time from the search the stay starts at the next quarter for two hours', () => {
  const now = new Date('2026-12-07T08:07:00')
  expect(nextQuarter(now).getMinutes()).toBe(30)
  expect(initialStay(new URLSearchParams(), now)).toEqual({ start: '2026-12-07T08:30', hours: 2 })
})

test('arrival steps are shown one per line, and the newest review with the owner reply', async () => {
  mockApi((request) => {
    if (route(request, 'GET', '/api/listings/l1/public'))
      return json({
        id: 'l1',
        name: 'Parking Qendra',
        arrivalInstructions: 'Hyr nga rruga anësore.\nParko majtas.',
      })
    if (route(request, 'GET', '/reviews'))
      return json(
        paged([
          {
            id: 'r1',
            rating: 4,
            comment: 'Shumë afër qendrës.',
            providerResponse: 'Faleminderit!',
            createdAt: '2026-12-01T10:00:00Z',
          },
        ]),
      )
    return undefined
  })
  renderWithProviders(
    <>
      <LotArrival locationId="l1" />
      <LotReviews locationId="l1" />
    </>,
  )

  const steps = await screen.findAllByRole('listitem')
  expect(steps.map((step) => step.textContent)).toEqual(['Hyr nga rruga anësore.', 'Parko majtas.'])
  expect(await screen.findByText('Shumë afër qendrës.')).toBeInTheDocument()
  expect(screen.getByLabelText('4 yje nga 5')).toBeInTheDocument()
  expect(screen.getByText('Faleminderit!')).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByText('Kodi')).not.toBeInTheDocument())
})

test('three reviews show first and the button opens five more at a time', async () => {
  const all = Array.from({ length: 10 }, (_, index) => ({
    id: `r${index}`,
    rating: 4,
    comment: `Koment ${index + 1}`,
    createdAt: '2026-12-20T10:00:00Z',
  }))
  mockApi((request) => (route(request, 'GET', '/reviews') ? json(paged(all)) : undefined))
  renderWithProviders(<LotReviews locationId="l1" />)

  const shown = () => screen.getAllByRole('article').map((review) => review.textContent)
  const more = await screen.findByRole('button', { name: 'Shfaq më shumë' })
  expect(shown()).toHaveLength(3)
  expect(shown()[0]).toContain('Koment 1')

  await userEvent.click(more)
  expect(shown()).toHaveLength(8)

  await userEvent.click(more)
  expect(shown()).toHaveLength(10)
  expect(screen.queryByRole('button', { name: 'Shfaq më shumë' })).not.toBeInTheDocument()
})

test('three reviews or fewer need no button', async () => {
  mockApi((request) =>
    route(request, 'GET', '/reviews')
      ? json(
          paged(
            [1, 2, 3].map((n) => ({ id: `r${n}`, rating: n, createdAt: '2026-12-20T10:00:00Z' })),
          ),
        )
      : undefined,
  )
  renderWithProviders(<LotReviews locationId="l1" />)

  expect(await screen.findAllByRole('article')).toHaveLength(3)
  expect(screen.queryByRole('button', { name: 'Shfaq më shumë' })).not.toBeInTheDocument()
})
