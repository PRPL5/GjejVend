import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Schemas } from '@/features/booking/bookingsApi'
import { toDateInput } from '@/lib/format'
import { json, mockApi, paged, renderRoute, route } from '@/test-utils'

const locationId = '11111111-1111-1111-1111-111111111111'
const bookingId = '22222222-2222-2222-2222-222222222222'

function ticket(overrides: Partial<Schemas['TicketView']> = {}): Schemas['TicketView'] {
  return {
    id: bookingId,
    reference: 'GVAB12CD34',
    status: 'Confirmed',
    locationId,
    locationName: 'Parkingu Qendra',
    addressLine: 'Rr. Agim Ramadani 1',
    latitude: 42.66,
    longitude: 21.16,
    arrivalInstructions: null,
    accessInstructions: 'Kodi i portës 4321',
    spaceLabel: null,
    vehiclePlate: '01ABC123',
    vehicleType: 'Car',
    startsAt: new Date(Date.now() + 3_600_000).toISOString(),
    endsAt: new Date(Date.now() + 3 * 3_600_000).toISOString(),
    expiresAt: null,
    totalAmount: 4.5,
    currency: 'EUR',
    ticketToken: 'abc123token',
    checkedInAt: null,
    checkedOutAt: null,
    cancelledAt: null,
    cancellationReason: null,
    hasReview: false,
    ...overrides,
  }
}

function preview(overrides: Partial<Schemas['CheckoutPreview']> = {}): Schemas['CheckoutPreview'] {
  return {
    locationId,
    locationName: 'Parkingu Qendra',
    addressLine: 'Rr. Agim Ramadani 1',
    isOpen: true,
    freeCapacity: 4,
    totalAmount: 3,
    currency: 'EUR',
    minutes: 120,
    defaultVehicle: {
      id: '33333333-3333-3333-3333-333333333333',
      plate: '01XYZ999',
      vehicleType: 'Suv',
    },
    ...overrides,
  }
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('checkout', () => {
  test('prefills the default vehicle, books and lands on the ticket', async () => {
    const calls = mockApi((request) => {
      if (route(request, 'GET', '/bookings/preview')) return json(preview())
      if (route(request, 'GET', `/me/favorites/${locationId}`)) return json({ saved: false })
      if (route(request, 'POST', '/bookings'))
        return json(ticket({ status: 'Pending', ticketToken: null }), 201)
      if (route(request, 'GET', `/bookings/${bookingId}`))
        return json(ticket({ status: 'Pending', ticketToken: null }))
    })
    const { router } = renderRoute(`/checkout/${locationId}`)

    expect(await screen.findByText('4 vende të lira')).toBeInTheDocument()
    expect(screen.getByLabelText('Targa')).toHaveValue('01XYZ999')
    expect(screen.getByLabelText('Lloji i automjetit')).toHaveValue('Suv')

    await userEvent.click(screen.getByRole('button', { name: 'Rezervo' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/bookings/${bookingId}/pay`))
    const body = await calls.find((r) => route(r, 'POST', '/bookings'))!.json()
    expect(body).toMatchObject({ locationId, vehiclePlate: '01XYZ999', vehicleType: 'Suv' })
  })

  test('shows a full lot and blocks booking', async () => {
    mockApi((request) => {
      if (route(request, 'GET', '/bookings/preview')) return json(preview({ freeCapacity: 0 }))
      if (route(request, 'GET', `/me/favorites/${locationId}`)) return json({ saved: false })
    })
    renderRoute(`/checkout/${locationId}`)

    expect(await screen.findByText('Plot')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rezervo' })).toBeDisabled()
  })

  test('explains a conflict from the API', async () => {
    mockApi((request) => {
      if (route(request, 'GET', '/bookings/preview')) return json(preview())
      if (route(request, 'GET', `/me/favorites/${locationId}`)) return json({ saved: false })
      if (route(request, 'POST', '/bookings'))
        return json({ code: 'booking_no_capacity', title: 'Full' }, 409)
    })
    renderRoute(`/checkout/${locationId}`)

    await userEvent.click(await screen.findByRole('button', { name: 'Rezervo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Parkingu është plot në këtë kohë.')
  })

  test.each([
    ['booking_too_many_unpaid', 'Paguani ose anuloni një nga rezervimet e papaguara së pari.'],
    ['booking_duplicate_plate', 'Keni tashmë një rezervim për këtë targë në këtë kohë.'],
  ])('%s leads the driver to their bookings', async (code, message) => {
    mockApi((request) => {
      if (route(request, 'GET', '/bookings/preview')) return json(preview())
      if (route(request, 'GET', `/me/favorites/${locationId}`)) return json({ saved: false })
      if (route(request, 'POST', '/bookings')) return json({ code, title: 'Conflict' }, 409)
    })
    const { router } = renderRoute(`/checkout/${locationId}`)

    await userEvent.click(await screen.findByRole('button', { name: 'Rezervo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    await userEvent.click(screen.getByRole('button', { name: 'Shiko rezervimet' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/bookings'))
  })
})

describe('ticket', () => {
  test('shows QR, access instructions and countdown for a confirmed booking', async () => {
    mockApi((request) =>
      route(request, 'GET', `/bookings/${bookingId}`) ? json(ticket()) : undefined,
    )
    renderRoute(`/bookings/${bookingId}`)

    expect(await screen.findByText('E konfirmuar')).toBeInTheDocument()
    expect(screen.getByTitle('Tregojeni këtë kod te hyrja.')).toBeInTheDocument()
    expect(screen.getByText('Kodi i portës 4321')).toBeInTheDocument()
    expect(screen.getByText(/^Fillon pas/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Navigo' })).toHaveAttribute(
      'href',
      expect.stringContaining('42.66,21.16'),
    )
  })

  test('shows the space the driver was given', async () => {
    mockApi((request) =>
      route(request, 'GET', `/bookings/${bookingId}`)
        ? json(ticket({ spaceLabel: 'A7' }))
        : undefined,
    )
    renderRoute(`/bookings/${bookingId}`)

    expect(await screen.findByText('Vendi')).toBeInTheDocument()
    expect(screen.getByText('A7')).toBeInTheDocument()
  })

  test('shows the last saved ticket when offline', async () => {
    localStorage.setItem(`gjejvend:ticket:${bookingId}`, JSON.stringify(ticket()))
    mockApi(() => {
      throw new TypeError('Failed to fetch')
    })
    renderRoute(`/bookings/${bookingId}`)

    expect(
      await screen.findByText('Pa lidhje. Po shihni të dhënat e fundit të ruajtura.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Parkingu Qendra')).toBeInTheDocument()
  })

  test('cancels with a reason', async () => {
    let current = ticket()
    const calls = mockApi((request) => {
      if (route(request, 'GET', `/bookings/${bookingId}`)) return json(current)
      if (route(request, 'POST', `/bookings/${bookingId}/cancel`)) {
        current = ticket({
          status: 'Cancelled',
          ticketToken: null,
          accessInstructions: null,
          cancellationReason: 'Ndryshim plani',
        })
        return json(null, 204)
      }
    })
    renderRoute(`/bookings/${bookingId}`)

    await userEvent.click(await screen.findByRole('button', { name: 'Anulo' }))
    const sheet = screen.getByRole('dialog', { name: 'Anulo rezervimin?' })
    await userEvent.type(within(sheet).getByLabelText('Arsyeja (opsionale)'), 'Ndryshim plani')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Po, anuloje' }))

    expect(await screen.findByText('E anuluar')).toBeInTheDocument()
    expect(
      await calls.find((r) => route(r, 'POST', `/bookings/${bookingId}/cancel`))!.json(),
    ).toEqual({ reason: 'Ndryshim plani' })
  })

  test.each([
    [{ paidAmount: 4.5, refundAmount: 2.25, currency: 'EUR' }, /Do t’ju kthehen 2,25/],
    [{ paidAmount: 4.5, refundAmount: 0, currency: 'EUR' }, /Është vonë për rimbursim/],
  ])('says how much money comes back before cancelling', async (refund, message) => {
    mockApi((request) => {
      if (route(request, 'GET', `/bookings/${bookingId}`)) return json(ticket())
      if (route(request, 'GET', `/api/payments/bookings/${bookingId}/refund-preview`))
        return json(refund)
    })
    renderRoute(`/bookings/${bookingId}`)

    await userEvent.click(await screen.findByRole('button', { name: 'Anulo' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  test('extending sends the driver to pay for the extra time', async () => {
    const calls = mockApi((request) => {
      if (route(request, 'GET', `/bookings/${bookingId}`)) return json(ticket())
      if (route(request, 'POST', `/bookings/${bookingId}/extend`))
        return json({ amountDue: 1.5, currency: 'EUR', checkoutUrl: '#pay-extension' })
    })
    renderRoute(`/bookings/${bookingId}`)

    await userEvent.click(await screen.findByRole('button', { name: 'Zgjat' }))
    const sheet = screen.getByRole('dialog', { name: 'Zgjat rezervimin' })
    expect(within(sheet).getByText(/Koha shtesë paguhet më parë/)).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Zgjat' }))

    await waitFor(() => expect(window.location.hash).toBe('#pay-extension'))
    expect(
      await calls.find((r) => route(r, 'POST', `/bookings/${bookingId}/extend`))!.json(),
    ).toHaveProperty('endsAt')
  })

  test('extending with nothing to pay closes the sheet', async () => {
    mockApi((request) => {
      if (route(request, 'GET', `/bookings/${bookingId}`)) return json(ticket())
      if (route(request, 'POST', `/bookings/${bookingId}/extend`))
        return json({ amountDue: 0, currency: 'EUR', checkoutUrl: null })
    })
    renderRoute(`/bookings/${bookingId}`)

    await userEvent.click(await screen.findByRole('button', { name: 'Zgjat' }))
    const sheet = screen.getByRole('dialog', { name: 'Zgjat rezervimin' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Zgjat' }))

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Zgjat rezervimin' })).not.toBeInTheDocument(),
    )
  })

  test('confirms a paid extension when the driver returns from payment', async () => {
    mockApi((request) =>
      route(request, 'GET', `/bookings/${bookingId}`) ? json(ticket()) : undefined,
    )
    renderRoute(`/bookings/${bookingId}?payment=success`)

    expect(
      await screen.findByText('Pagesa u krye. Koha e re e mbarimit shfaqet këtu pas pak.'),
    ).toBeInTheDocument()
  })

  test('asks for a review after a completed booking', async () => {
    const calls = mockApi((request) => {
      if (route(request, 'GET', `/bookings/${bookingId}`))
        return json(ticket({ status: 'Completed', ticketToken: null }))
      if (route(request, 'POST', `/bookings/${bookingId}/review`))
        return json({ id: 'r1', rating: 5 }, 201)
    })
    renderRoute(`/bookings/${bookingId}`)

    await userEvent.click(await screen.findByRole('button', { name: '5 yje' }))
    await userEvent.click(screen.getByRole('button', { name: 'Dërgo vlerësimin' }))

    expect(await screen.findByText('Faleminderit për vlerësimin.')).toBeInTheDocument()
    expect(
      await calls.find((r) => route(r, 'POST', `/bookings/${bookingId}/review`))!.json(),
    ).toEqual({ rating: 5, comment: null })
  })
})

describe('lists', () => {
  test('my bookings splits upcoming and past with status words', async () => {
    const booked = {
      true: { ...ticket(), id: 'a', status: 'Confirmed', locationName: 'Lot A', isPaid: true },
      false: { ...ticket(), id: 'b', status: 'Completed', locationName: 'Lot B', isPaid: false },
    }
    mockApi((request) => {
      const open = new URL(request.url).searchParams.get('open') as 'true' | 'false'
      return route(request, 'GET', '/bookings') ? json(paged([booked[open]])) : undefined
    })
    renderRoute('/bookings')

    await screen.findByText('Lot B')
    const upcoming = (await screen.findByRole('heading', { name: 'Të ardhshme' })).closest(
      'section',
    )!
    expect(screen.getAllByRole('link', { name: 'Dëftesa' })).toHaveLength(1)
    const past = screen.getByRole('heading', { name: 'Të kaluara' }).closest('section')!
    expect(within(upcoming).getByRole('link', { name: /Lot A/ })).toHaveAttribute(
      'href',
      '/bookings/a',
    )
    expect(within(past).getByText('E përfunduar')).toBeInTheDocument()
  })

  test('my bookings shows the empty history state', async () => {
    mockApi((request) => (route(request, 'GET', '/bookings') ? json(paged([])) : undefined))
    renderRoute('/bookings')

    expect(await screen.findByText('Ende nuk keni rezervime.')).toBeInTheDocument()
  })

  test('notifications can be marked read', async () => {
    let unread = true
    const calls = mockApi((request) => {
      if (route(request, 'GET', '/me/notifications')) {
        return json(
          paged([
            {
              id: 'n1',
              type: 'booking_cancelled',
              title: 'Booking cancelled',
              body: 'Booking GVAB12CD34',
              entityType: 'booking',
              entityId: bookingId,
              readAt: unread ? null : new Date().toISOString(),
              createdAt: new Date().toISOString(),
            },
          ]),
        )
      }
      if (route(request, 'GET', '/me/notifications/unread-count'))
        return json({ count: unread ? 1 : 0 })
      if (route(request, 'POST', '/me/notifications/n1/read')) {
        unread = false
        return json(null, 204)
      }
    })
    renderRoute('/notifications')

    expect(await screen.findByText('Rezervimi u anulua')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Shëno si të lexuar' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Shëno si të lexuar' })).not.toBeInTheDocument(),
    )
    expect(calls.some((r) => route(r, 'POST', '/me/notifications/n1/read'))).toBe(true)
  })

  test('owner checks in an arrival', async () => {
    let status: Schemas['BookingStatus'] = 'Confirmed'
    const arrival = () => ({
      id: bookingId,
      reference: 'GVAB12CD34',
      status,
      locationId,
      locationName: 'Parkingu Qendra',
      vehiclePlate: '01ABC123',
      vehicleType: 'Car',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      checkedInAt: null,
      checkedOutAt: null,
    })
    mockApi((request) => {
      if (route(request, 'GET', '/owner/arrivals')) return json(paged([arrival()]))
      if (route(request, 'POST', `/bookings/${bookingId}/check-in`)) {
        status = 'Active'
        return json(arrival())
      }
    })
    renderRoute('/owner/arrivals')

    await userEvent.click(await screen.findByRole('button', { name: 'Regjistro hyrjen' }))

    expect(await screen.findByRole('button', { name: 'Regjistro daljen' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('01ABC123: Në parking')
  })

  test('check-in shows from one hour before the start, next to the space', async () => {
    const arrival = (id: string, minutes: number, spaceLabel: string) => ({
      id,
      reference: id,
      status: 'Confirmed',
      locationId,
      locationName: 'Parkingu Qendra',
      spaceLabel,
      vehiclePlate: id,
      vehicleType: 'Car',
      startsAt: new Date(Date.now() + minutes * 60_000).toISOString(),
      endsAt: new Date(Date.now() + 300 * 60_000).toISOString(),
      checkedInAt: null,
      checkedOutAt: null,
    })
    mockApi((request) =>
      route(request, 'GET', '/owner/arrivals')
        ? json(paged([arrival('SOON', 55, 'A1'), arrival('LATER', 65, 'A2')]))
        : undefined,
    )
    renderRoute('/owner/arrivals')

    const soon = (await screen.findByText('SOON')).closest('li')!
    const later = screen.getByText('LATER').closest('li')!
    expect(within(soon).getByRole('button', { name: 'Regjistro hyrjen' })).toBeInTheDocument()
    expect(within(soon).getByText(/Vendi A1/)).toBeInTheDocument()
    expect(within(later).queryByRole('button', { name: 'Regjistro hyrjen' })).toBeNull()
  })

  test('owner opens a later day, cannot check in early and cancels with a reason', async () => {
    const later = new Date(Date.now() + 3 * 86_400_000)
    const calls = mockApi((request) => {
      if (route(request, 'GET', '/owner/arrivals'))
        return json(
          paged([
            {
              id: bookingId,
              reference: 'GVAB12CD34',
              status: 'Confirmed',
              locationId,
              locationName: 'Parkingu Qendra',
              vehiclePlate: '01ABC123',
              vehicleType: 'Car',
              startsAt: later.toISOString(),
              endsAt: new Date(later.getTime() + 3_600_000).toISOString(),
              checkedInAt: null,
              checkedOutAt: null,
            },
          ]),
        )
      if (route(request, 'POST', `/bookings/${bookingId}/cancel`)) return json(null, 204)
    })
    renderRoute('/owner/arrivals')

    fireEvent.change(await screen.findByLabelText('Dita'), {
      target: { value: toDateInput(later) },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Anulo rezervimin' }))
    await userEvent.type(screen.getByLabelText('Arsyeja'), 'Punime në rrugë')
    await userEvent.click(screen.getByRole('button', { name: 'Po, anuloje' }))

    await waitFor(() =>
      expect(calls.some((r) => route(r, 'POST', `/bookings/${bookingId}/cancel`))).toBe(true),
    )
    const request = calls.find((r) => route(r, 'POST', `/bookings/${bookingId}/cancel`))!
    expect(await request.json()).toEqual({ reason: 'Punime në rrugë' })
    expect(screen.queryByRole('button', { name: 'Regjistro hyrjen' })).not.toBeInTheDocument()
    const asked = calls.filter((r) => route(r, 'GET', '/owner/arrivals')).at(-1)!
    expect(new URL(asked.url).searchParams.get('From')).toBe(
      new Date(`${toDateInput(later)}T00:00:00`).toISOString(),
    )
  })

  test('a refused check-in puts the arrival back and says why', async () => {
    let refuse: (response: Response) => void = () => {}
    mockApi((request) => {
      if (route(request, 'GET', '/owner/arrivals'))
        return json(paged([{ ...ticket(), startsAt: new Date().toISOString() }]))
      if (route(request, 'POST', `/bookings/${bookingId}/check-in`))
        return new Promise<Response>((resolve) => (refuse = resolve))
    })
    renderRoute('/owner/arrivals')

    await userEvent.click(await screen.findByRole('button', { name: 'Regjistro hyrjen' }))
    expect(await screen.findByRole('button', { name: 'Regjistro daljen' })).toBeInTheDocument()

    refuse(json({ code: 'booking_check_in_too_early', title: 'Early' }, 409))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Regjistro hyrjen' })).toBeInTheDocument()
  })

  test('show more adds the next page of favourites', async () => {
    const favorite = (n: number) => ({
      locationId: `f${n}`,
      name: `Lot ${n}`,
      addressLine: 'Rr. 1',
    })
    const all = Array.from({ length: 23 }, (_, index) => favorite(index + 1))
    mockApi((request) => {
      const page = Number(new URL(request.url).searchParams.get('Page'))
      return route(request, 'GET', '/me/favorites')
        ? json(paged(all.slice((page - 1) * 20, page * 20), all.length))
        : undefined
    })
    renderRoute('/favorites')

    expect(await screen.findAllByRole('listitem')).toHaveLength(20)
    await userEvent.click(screen.getByRole('button', { name: 'Shfaq më shumë' }))

    expect(await screen.findByText('Lot 23')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(23)
    expect(screen.queryByRole('button', { name: 'Shfaq më shumë' })).not.toBeInTheDocument()
  })
})
