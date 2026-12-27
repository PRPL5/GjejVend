import { screen } from '@testing-library/react'
import { act } from 'react'
import { RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSession } from '@/features/auth/session'
import { json, mockApi, paged, renderWithClient } from '@/test-utils'
import { router } from './router'

beforeEach(() => {
  useSession.setState({ session: null })
  mockApi((request) => (request.url.includes('/api/search') ? json(paged([])) : undefined))
})
afterEach(() => vi.unstubAllGlobals())

async function open(path: string) {
  await act(() => router.navigate(path))
  renderWithClient(<RouterProvider router={router} />)
}

test('an unknown address offers a way back', async () => {
  await open('/kjo-nuk-ekziston')

  expect(await screen.findByRole('heading', { name: 'Faqja nuk u gjet' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Shko te faqja kryesore' })).toHaveAttribute('href', '/')
})

test.each(['/owner', '/me/invoices', '/bookings/b1/receipt', '/bookings/b1/pay'])(
  'a guest on %s is asked to sign in',
  async (path) => {
    await open(path)

    expect(
      await screen.findByRole('link', { name: 'Hyni në llogari për të vazhduar.' }),
    ).toHaveAttribute('href', '/sign-in')
  },
)

test('a broken date in a map link does not break the page', async () => {
  await open('/map?from=abc&to=def')

  expect(await screen.findByRole('heading', { name: 'Gjej parking' })).toBeInTheDocument()
})
