import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSession } from '@/features/auth/session'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { OwnerDashboardPage } from './OwnerDashboardPage'

beforeEach(() =>
  useSession.setState({
    session: {
      accessToken: 'token',
      refreshToken: 'refresh',
      expiresAt: 4_102_444_800,
      email: 'owner@example.test',
    },
  }),
)

afterEach(() => {
  vi.unstubAllGlobals()
  useSession.setState({ session: null })
})

const days = Array.from({ length: 60 }, (_, index) => ({
  date: new Date(Date.UTC(2026, 10, 1 + index)).toISOString().slice(0, 10),
  gross: 0,
  commission: 0,
  net: index >= 53 ? 10 : index >= 46 ? 5 : 1,
  paidBookings: 1,
}))

test('an admin without a car park sees no errors and asks the server for no owner data', async () => {
  const calls = mockApi((request) =>
    route(request, 'GET', '/me') ? json({ id: 'a1', roles: ['Customer', 'Admin'] }) : undefined,
  )
  renderWithProviders(<OwnerDashboardPage />)

  expect(await screen.findByRole('link', { name: 'Hap administrimin' })).toHaveAttribute(
    'href',
    '/admin',
  )
  expect(screen.getByRole('link', { name: 'Listo parkingun' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/me'])
})

test('earnings show the last week against the one before, and switch to 30 days', async () => {
  mockApi((request) => {
    if (route(request, 'GET', '/me')) return json({ id: 'o1', roles: ['Customer', 'Provider'] })
    if (route(request, 'GET', '/api/owner/earnings/daily')) return json(days)
    if (route(request, 'GET', '/api/owner/earnings')) return json({ balance: 12.5 })
    return json(paged([]))
  })
  renderWithProviders(<OwnerDashboardPage />)

  const card = (await screen.findByRole('heading', { name: 'Fitimi yt' })).closest('section')!
  expect(
    await within(card).findByText('+100% krahasuar me 7 ditët e mëparshme'),
  ).toBeInTheDocument()
  expect(within(card).getAllByRole('row')).toHaveLength(7)

  await userEvent.click(within(card).getByRole('button', { name: '30 ditë' }))
  expect(within(card).getAllByRole('row')).toHaveLength(30)
  expect(await screen.findByText(/12,50/)).toBeInTheDocument()

  within(card)
    .getByRole('group', { name: /Fitimi yt sipas ditës/ })
    .focus()
  await userEvent.keyboard('{ArrowLeft}')
  expect(within(card).getByRole('status')).toHaveTextContent(/30 dhj.*10,00.*1 rezervim/)
})
