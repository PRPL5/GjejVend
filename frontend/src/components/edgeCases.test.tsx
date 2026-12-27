import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, renderRoute, renderWithProviders, route } from '@/test-utils'
import { InvalidSummary, useInvalidFields } from './InvalidSummary'
import { useOfflineToast } from './useOfflineToast'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function Offline() {
  useOfflineToast()
  return null
}

test('without internet a notice explains it in words and goes away when the connection is back', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  renderWithProviders(<Offline />)

  expect(screen.getByRole('status')).toHaveTextContent('Nuk ka lidhje me internetin')
  expect(screen.getByRole('button', { name: 'Provo tani' })).toBeInTheDocument()

  online.mockReturnValue(true)
  act(() => {
    window.dispatchEvent(new Event('online'))
  })
  expect(screen.queryByText(/Nuk ka lidhje/)).not.toBeInTheDocument()
})

function Form() {
  const invalid = useInvalidFields()
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        invalid.reset()
      }}
      {...invalid.formProps}
    >
      <input aria-label="Emri" required />
      <input aria-label="Çmimi" required />
      <InvalidSummary count={invalid.count} />
      <button type="submit">Vazhdo</button>
    </form>
  )
}

test('invalid fields are counted in words and marked', async () => {
  render(<Form />)

  await userEvent.click(screen.getByRole('button', { name: 'Vazhdo' }))

  expect(await screen.findByText('Rregullo 2 fusha për të vazhduar.')).toBeInTheDocument()
  expect(screen.getByLabelText('Emri')).toHaveAttribute('aria-invalid', 'true')
  await userEvent.type(screen.getByLabelText('Emri'), 'Qendra')
  expect(await screen.findByText('Rregullo 1 fushë për të vazhduar.')).toBeInTheDocument()
  expect(screen.getByLabelText('Emri')).not.toHaveAttribute('aria-invalid')
})

const ticket = {
  id: 'b1',
  reference: 'GV-1',
  status: 'Expired',
  locationId: 'l1',
  locationName: 'Parking Qendra',
  addressLine: 'Rr. Agim Ramadani 12',
  startsAt: '2026-12-07T08:00:00Z',
  endsAt: '2026-12-07T10:00:00Z',
  vehiclePlate: '01-234-AB',
  vehicleType: 'Car',
  totalAmount: 2,
  currency: 'EUR',
}

test.each([
  ['Expired', 'Rezervimi nuk u pagua në kohë'],
  ['Cancelled', 'Rezervimi u anulua'],
  ['NoShow', 'Nuk arrite brenda kohës'],
])('a %s ticket says what happened and offers to book again', async (status, text) => {
  mockApi((request) =>
    route(request, 'GET', '/bookings/b1') ? json({ ...ticket, status }) : undefined,
  )
  renderRoute('/bookings/b1')

  expect(await screen.findByText(new RegExp(text))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Rezervo sërish' })).toHaveAttribute(
    'href',
    '/parking/l1',
  )
})
