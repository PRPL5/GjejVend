import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { useSession } from '@/features/auth/session'
import { json, mockApi, route } from '@/test-utils'
import { AdminLayout } from './AdminLayout'
import { AdminUsersPage } from './AdminUsersPage'

afterEach(() => {
  vi.unstubAllGlobals()
  useSession.setState({ session: null })
})

const me = { id: 'admin-1', roles: ['Customer', 'Admin'] }
const arta = {
  id: 'u2',
  email: 'arta@example.test',
  firstName: 'Arta',
  lastName: 'Krasniqi',
  roles: ['Customer'],
}
const self = {
  id: 'admin-1',
  email: 'admin@example.test',
  firstName: null,
  lastName: null,
  roles: ['Customer', 'Admin'],
}

function renderAdmin() {
  useSession.setState({
    session: {
      accessToken: 'token',
      refreshToken: 'refresh',
      expiresAt: 4_102_444_800,
      email: 'admin@example.test',
    },
  })
  const router = createMemoryRouter(
    [
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [{ path: '/admin/users', element: <AdminUsersPage /> }],
      },
    ],
    { initialEntries: ['/admin/users'] },
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

test('a user who is not an admin sees no access', async () => {
  mockApi((request) =>
    route(request, 'GET', '/me') ? json({ id: 'u2', roles: ['Customer'] }) : undefined,
  )
  renderAdmin()

  expect(await screen.findByRole('heading', { name: 'Nuk ke qasje' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Përdoruesit dhe rolet' })).not.toBeInTheDocument()
})

test('an admin makes another user an admin', async () => {
  let users = [self, arta]
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/me')) return json(me)
    if (route(request, 'GET', '/api/admin/users')) return json(users)
    if (route(request, 'PUT', '/api/admin/users/u2/roles/Admin')) {
      const promoted = { ...arta, roles: ['Customer', 'Admin'] }
      users = [self, promoted]
      return json(promoted)
    }
    return undefined
  })
  renderAdmin()

  const row = (await screen.findByText('Arta Krasniqi')).closest('li')!
  expect(within(row).getByText('Shofer')).toBeInTheDocument()
  await userEvent.click(within(row).getByRole('button', { name: 'Bëje admin: Arta Krasniqi' }))

  expect(await within(row).findByText('Shofer · Admin')).toBeInTheDocument()
  expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(1)
  const own = (await screen.findByText('admin@example.test')).closest('li')!
  expect(
    within(own).getByRole('button', { name: 'Hiq adminin: admin@example.test' }),
  ).toBeDisabled()
})

test('searching sends the text to the api', async () => {
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/me')) return json(me)
    if (route(request, 'GET', '/api/admin/users')) return json([])
    return undefined
  })
  renderAdmin()

  await userEvent.type(await screen.findByRole('searchbox', { name: 'Kërko përdorues' }), 'arta')
  await userEvent.click(screen.getByRole('button', { name: 'Kërko përdorues' }))

  expect(await screen.findByText('Nuk u gjet asnjë përdorues.')).toBeInTheDocument()
  expect(calls.some((call) => new URL(call.url).searchParams.get('q') === 'arta')).toBe(true)
})

test('removing an owner asks first and says what happens to the car parks', async () => {
  const owner = { ...arta, status: 'Active', roles: ['Customer', 'Provider'] }
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/me')) return json(me)
    if (route(request, 'GET', '/api/admin/users')) return json([owner])
    if (route(request, 'DELETE', '/api/admin/users/u2/roles/Provider')) return json(arta)
    return undefined
  })
  renderAdmin()

  await userEvent.click(await screen.findByRole('button', { name: 'Hiq pronarin: Arta Krasniqi' }))
  expect(screen.getByText(/Parkingjet e këtij pronari hiqen nga harta/)).toBeInTheDocument()
  expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Po, hiqe' }))

  await vi.waitFor(() =>
    expect(calls.some((call) => route(call, 'DELETE', '/api/admin/users/u2/roles/Provider'))).toBe(
      true,
    ),
  )
})

test('an admin suspends an account and reactivates it, but not their own', async () => {
  let current = { ...arta, status: 'Active' }
  mockApi((request) => {
    if (route(request, 'GET', '/me')) return json(me)
    if (route(request, 'GET', '/api/admin/users'))
      return json([{ ...self, status: 'Active' }, current])
    if (route(request, 'PUT', '/api/admin/users/u2/suspension'))
      return json((current = { ...arta, status: 'Suspended' }))
    if (route(request, 'DELETE', '/api/admin/users/u2/suspension'))
      return json((current = { ...arta, status: 'Active' }))
    return undefined
  })
  renderAdmin()

  await userEvent.click(await screen.findByRole('button', { name: 'Pezullo: Arta Krasniqi' }))
  await userEvent.click(screen.getByRole('button', { name: 'Po, pezulloje' }))

  expect(await screen.findByText('Llogari e pezulluar')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Riaktivizo: Arta Krasniqi' }))
  expect(await screen.findByRole('button', { name: 'Pezullo: Arta Krasniqi' })).toBeInTheDocument()
  expect(screen.queryByText('Llogari e pezulluar')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Pezullo: admin@example.test' })).toBeDisabled()
})
