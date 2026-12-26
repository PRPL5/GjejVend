import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, renderWithProviders, route } from '@/test-utils'
import { TestCheckoutPage } from './TestCheckoutPage'

afterEach(() => vi.unstubAllGlobals())

const pending = {
  reference: 'fake_pay_1',
  bookingReference: 'GV12345678',
  amount: 3,
  currency: 'EUR',
  status: 'Pending',
  returnPath: '/bookings/b1/pay',
}

function renderPage() {
  renderWithProviders(
    <Routes>
      <Route path="/fake-checkout/:reference" element={<TestCheckoutPage />} />
      <Route path="/bookings/:id/pay" element={<p>payment page</p>} />
    </Routes>,
    '/fake-checkout/fake_pay_1',
  )
}

test('the driver pays on the test page and goes back to the booking', async () => {
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/api/payments/test-checkout/fake_pay_1')) return json(pending)
    if (route(request, 'POST', '/api/payments/test-checkout/fake_pay_1/pay'))
      return json({ ...pending, status: 'Succeeded' })
    return undefined
  })
  renderPage()

  expect(await screen.findByText('GV12345678')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Paguaj/ }))

  expect(await screen.findByText('payment page')).toBeInTheDocument()
  expect(calls.some((call) => call.method === 'POST')).toBe(true)
})

test('a paid booking is not paid twice', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/payments/test-checkout/fake_pay_1')
      ? json({ ...pending, status: 'Succeeded' })
      : undefined,
  )
  renderPage()

  expect(await screen.findByRole('link', { name: 'Hap biletën' })).toHaveAttribute(
    'href',
    '/bookings/b1',
  )
  expect(screen.queryByRole('button', { name: /Paguaj/ })).toBeNull()
})
