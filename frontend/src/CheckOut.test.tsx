import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import CheckOut from './CheckOut'
import PaymentDetails from './PaymentDetails'
import type { Booking } from './ReservationList'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(status = 204, received: number | null = 80) {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  const request = vi.fn(async (url: string, _init?: RequestInit) =>
    url.endsWith('/csrf/') ? Response.json({ csrfToken: 'test' }) : new Response(null, { status }))
  vi.stubGlobal('fetch', request)
  const onRefresh = vi.fn()
  const booking: Booking = {
    id: 8, version: 'v1', first_name: 'Eva', last_name: 'Petrova', phone: '123456',
    headcount: 2, total: '300.00', currency: 'EUR', internal_notes: '', pending_deadline: null,
    payment: received === null ? undefined : {
      received: received.toFixed(2), outstanding: Math.max(300 - received, 0).toFixed(2),
      excess: Math.max(received - 300, 0).toFixed(2), receipts: [],
      status: received >= 300 ? 'fully_paid' : received ? 'deposit' : 'unpaid',
    },
    rooms: [1, 2, 3].map(id => ({
      room_id: id, assignment_id: 10 + id, number: String(100 + id), max_occupancy: 2,
      arrival: '2026-12-20', departure: '2026-12-24', status: id === 3 ? 'confirmed' : 'checked_in',
      agreed_amount: '100.00', charge: '100.00', early_charge: id === 1 ? '50.00' : null,
      cancelled_at: null, check_in: null, checked_in_at: null, checked_out_at: null,
    })),
  }
  render(<CheckOut hotelId="2" booking={booking} language="en" onSignedOut={vi.fn()} onRefresh={onRefresh} />)
  fireEvent.click(screen.getByText('Check out'))
  return { request, onRefresh, booking }
}

it.each([['full', '50.00'], ['partial', '20.50']])('confirms the %s refund in the checkout request', async (mode, amount) => {
  const { request, onRefresh } = setup(204, 300)
  fireEvent.change(screen.getByLabelText('Early departure charge'), { target: { value: 'actual' } })
  fireEvent.change(screen.getByLabelText('Refund decision'), { target: { value: mode } })
  fireEvent.change(screen.getByLabelText('Refund method'), { target: { value: 'cash' } })
  if (mode === 'partial') {
    fireEvent.change(screen.getByLabelText('Refund amount'), { target: { value: '50' } })
    expect(screen.queryByRole('checkbox')).toBeNull()
    fireEvent.change(screen.getByLabelText('Refund amount'), { target: { value: '20,50' } })
    expect(screen.getByText(/Still refundable.*29.50/)).toBeTruthy()
  }
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.change(screen.getByLabelText('Refund method'), { target: { value: 'card' } })
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Check out and record refund'))
  await waitFor(() => expect(onRefresh).toHaveBeenCalledWith(true))
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body)).refund).toEqual({
    amount, method: 'card', confirmed: true, request_key: expect.any(String), notes: '',
  })
})

it.each([['none', '100.00'], ['later', '50.00']])('handles %s without recording money returned', async (mode, charge) => {
  const { request, onRefresh } = setup(204, 300)
  fireEvent.change(screen.getByLabelText('Early departure charge'), { target: { value: 'actual' } })
  fireEvent.change(screen.getByLabelText('Refund decision'), { target: { value: mode } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Confirm checkout'))
  await waitFor(() => expect(onRefresh).toHaveBeenCalledWith(true))
  const body = JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))
  expect(body.refund).toBeUndefined()
  expect(body.departures[0].amount).toBe(charge)
})

it.each([['full', '100.00', '0.00'], ['partial', '60.25', '39.75'], ['retain', '0.00', '100.00']])(
  'saves the %s cancellation decision without recording a return', async (mode, refund, retained) => {
    const { booking, request } = setup(204, 400)
    cleanup()
    booking.payment!.cancellation_available = '100.00'
    const onSaved = vi.fn()
    request.mockResolvedValueOnce(Response.json({ csrfToken: 'test' })).mockResolvedValueOnce(Response.json(booking))
    render(<PaymentDetails hotelId="2" booking={booking} language="en" onSignedOut={vi.fn()} onRefresh={vi.fn()} onSaved={onSaved} />)
    fireEvent.change(screen.getByLabelText('Cancellation decision'), { target: { value: mode } })
    if (mode === 'partial') {
      fireEvent.change(screen.getByLabelText('Amount to refund'), { target: { value: '101' } })
      expect(screen.getByText('Save decision').closest('button')?.disabled).toBe(true)
      fireEvent.change(screen.getByLabelText('Amount to refund'), { target: { value: '60,25' } })
    }
    fireEvent.click(screen.getByText('Save decision'))
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
    const [url, init] = request.mock.calls.at(-1)!
    expect(url).toContain('/reservations/8/cancellation-decision/')
    expect(JSON.parse(String(init?.body))).toMatchObject({ version: 'v1', refund_amount: refund, retained })
    expect(screen.queryByText('Save refund')).toBeNull()
  })

it('records the exact pending cancellation refund only after confirmation', async () => {
  const { booking, request } = setup(204, 400)
  cleanup()
  booking.payment!.pending_decisions = [{ id: 21, amount: '60.00', cancelled_at: '2026-01-01T10:00:00Z' }]
  const onSaved = vi.fn()
  request.mockResolvedValueOnce(Response.json({ csrfToken: 'test' })).mockResolvedValueOnce(Response.json(booking))
  render(<PaymentDetails hotelId="2" booking={booking} language="en" onSignedOut={vi.fn()} onRefresh={vi.fn()} onSaved={onSaved} />)
  fireEvent.click(screen.getByText('Record returned money'))
  expect(screen.queryByLabelText('Refund decision')).toBeNull()
  fireEvent.change(screen.getByLabelText('Refund method'), { target: { value: 'cash' } })
  expect(screen.getByText('Save refund').closest('button')?.disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Save refund'))
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
    amount: '60.00', decision_id: 21, confirmed: true, method: 'cash',
  })
})

it('records a deferred refund from Reservations without repeating checkout', async () => {
  const { booking, request } = setup(204, 350)
  cleanup()
  const onSaved = vi.fn()
  booking.rooms[0].status = 'checked_out'
  booking.rooms[0].checked_out_at = new Date(Date.now() - 86400000).toISOString()
  booking.rooms[0].departure = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  request.mockResolvedValueOnce(Response.json({ csrfToken: 'test' })).mockResolvedValueOnce(Response.json(booking))
  render(<PaymentDetails hotelId="2" booking={booking} language="en" onSignedOut={vi.fn()} onRefresh={vi.fn()} onSaved={onSaved} />)
  fireEvent.click(screen.getByText('Record refund'))
  fireEvent.change(screen.getByLabelText('Refund decision'), { target: { value: 'full' } })
  fireEvent.change(screen.getByLabelText('Refund method'), { target: { value: 'cash' } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Save refund'))
  await waitFor(() => expect(onSaved).toHaveBeenCalled())
  expect(request.mock.calls.at(-1)?.[0]).toContain('/reservations/8/refunds/')
})

it('checks out only the selected room and requires renewed review after a price change', async () => {
  const { request, onRefresh } = setup()
  const confirm = screen.getByText('Confirm checkout').closest('button')
  expect(confirm?.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Rooms to check out'), { target: { value: '11' } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.change(screen.getByLabelText('Early departure charge'), { target: { value: 'actual' } })
  expect(confirm?.disabled).toBe(true)
  expect(screen.getByText('€250.00')).toBeTruthy()
  expect(screen.getByText('€170.00')).toBeTruthy()
  expect(screen.getByText(/unpaid balance/)).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(confirm!)
  await waitFor(() => expect(onRefresh).toHaveBeenCalledWith(true))
  const [url, options] = request.mock.calls.at(-1)!
  expect(url).toContain('/hotels/2/reservations/8/check-out/')
  expect(JSON.parse(String(options?.body))).toEqual({
    version: 'v1', departures: [{ assignment_id: 11, basis: 'actual', amount: '50.00' }], payment_reviewed: true,
  })
})

it('validates custom charges and handles stale bookings without reporting success', async () => {
  const { request, onRefresh } = setup(409)
  fireEvent.change(screen.getByLabelText('Early departure charge'), { target: { value: 'custom' } })
  fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '75,50' } })
  expect(screen.getByText('€275.50')).toBeTruthy()
  expect(screen.getByText('€195.50')).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Confirm checkout'))
  await screen.findByText(/Checkout unconfirmed/)
  expect(onRefresh).not.toHaveBeenCalled()
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body)).departures).toEqual([
    { assignment_id: 11, basis: 'custom', amount: '75.50' },
    { assignment_id: 12, basis: 'original', amount: '100.00' },
  ])
  fireEvent.click(screen.getByText('Refresh'))
  expect(onRefresh).toHaveBeenCalledWith(false)
})

it('recalculates a paid reservation as excess after a reduced charge', () => {
  setup(204, 300)
  expect(screen.getByText('Fully paid')).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.change(screen.getByLabelText('Early departure charge'), { target: { value: 'custom' } })
  expect(screen.queryByRole('checkbox')).toBeNull()
  fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '49.99' } })
  expect(screen.getByText('Excess paid')).toBeTruthy()
  expect(screen.getByText('€50.01')).toBeTruthy()
  expect(screen.getByText(/No refund/)).toBeTruthy()
  expect(screen.getByText('Confirm checkout').closest('button')?.disabled).toBe(true)
})

it('applies an existing excess to an increased charge', () => {
  setup(204, 320)
  expect(screen.getByText('€20.00')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Early departure charge'), { target: { value: 'custom' } })
  fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '135.01' } })
  expect(screen.getByText('Outstanding')).toBeTruthy()
  expect(screen.getByText('€15.01')).toBeTruthy()
})

it('requires a refresh if payment data is unavailable', () => {
  const { onRefresh } = setup(204, null)
  expect(screen.queryByText('Confirm checkout')).toBeNull()
  fireEvent.click(screen.getByText('Refresh'))
  expect(onRefresh).toHaveBeenCalledWith(false)
})
