import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AccountPage from './AccountPage'

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function setup(fail = false, cancellationStatus = 204, arrival = false) {
  let cancelled = false
  let attempts = 0
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  history.replaceState(null, '', '/account/?hotel=8&view=reservations')
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('auth/me/')) return Response.json({
      user: { email: 'owner@example.com' }, hotels: [{ id: 8, name: 'Park', city: 'Sofia' }],
    })
    if (url.endsWith('auth/csrf/')) return Response.json({ csrfToken: 'token' })
    if (url.includes('/availability/')) return Response.json({ rooms: [{ id: 8, number: '101', max_occupancy: 2 }] })
    if (url.includes('/quote/?editing=4')) return Response.json({
      total: '160.00', subtotal: '160.00', currency: 'EUR', rooms: [{ preserved: true, agreed_amount: '160.00' }],
    })
    if (url.endsWith('/check-in/')) return new Response(null, { status: 204 })
    if (url.endsWith('/cancel/')) {
      cancelled = cancellationStatus === 204
      return new Response(null, { status: cancellationStatus })
    }
    if (init?.method === 'PATCH') return Response.json({ id: 4 })
    if (fail) {
      fail = false
      return new Response(null, { status: 500 })
    }
    if (url.includes('status=pending')) return Response.json({ count: 0, results: [] })
    const booking = {
      payment: { status: cancelled ? null : 'unpaid', received: '0.00', outstanding: '160.00', excess: '0.00', receipts: [] },
      id: 4, version: 'v1', first_name: 'Eva', last_name: 'Petrova', phone: '123456', headcount: 2,
      internal_notes: 'Late arrival', total: '160.00', currency: 'EUR',
      rooms: [{ room_id: 8, max_occupancy: 2, number: '101', status: cancelled ? 'cancelled' : arrival ? 'confirmed' : 'pending',
        assignment_id: 17, check_in: arrival ? 'clean' : null,
        cancelled_at: cancelled ? '2027-01-02T12:00:00Z' : null, arrival: '2027-05-01', departure: '2027-05-03', agreed_amount: '160.00' }],
    }
    if (url.endsWith('/payments/')) {
      if (++attempts === 1) throw new Error('Connection interrupted')
      return Response.json({ ...booking, version: 'v2', payment: {
        status: 'deposit', received: '40.50', outstanding: '119.50', excess: '0.00',
        receipts: [{ id: 2, amount: '40.50', currency: 'EUR', method: 'card', kind: 'deposit', received_on: '2026-01-02' }],
      } })
    }
    return Response.json({ count: 26, next: url.includes('page=2') ? null : 'next', results: [booking] })
  })
  vi.stubGlobal('fetch', request)
  render(<AccountPage />)
  return request
}

it('checks in a single room only after confirmation', async () => {
  const request = setup(false, 204, true)
  fireEvent.click(await screen.findByText('Eva Petrova'))
  fireEvent.click(screen.getByText('Check in'))
  fireEvent.click(screen.getByText('Cancel'))
  expect(request.mock.calls.some(([url]) => url.endsWith('/check-in/'))).toBe(false)
  fireEvent.click(screen.getByText('Check in'))
  fireEvent.click(screen.getByText('Confirm check-in'))
  await screen.findByText(/Check-in complete/)
  const post = request.mock.calls.find(([url]) => url.endsWith('/reservations/4/check-in/'))
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({ version: 'v1', assignment_ids: [17], dirty_overrides: [] })
})

it('opens reservation details, filters the selected hotel and resets pagination', async () => {
  const request = setup()
  fireEvent.click(await screen.findByText('Eva Petrova'))
  expect(screen.getByText(/Late arrival/).closest('details')?.open).toBe(true)
  fireEvent.click(screen.getByText('Next'))
  await waitFor(() => expect(request.mock.calls.at(-1)?.[0]).toContain('/8/reservations/?page=2'))
  fireEvent.change(screen.getByLabelText('Night of'), { target: { value: '2027-05-01' } })
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'pending' } })
  await screen.findByText('No matching reservations')
  expect(request.mock.calls.at(-1)?.[0]).toContain('page=1&date=2027-05-01&status=pending')
  fireEvent.click(screen.getByText('Clear filters'))
  await screen.findByText('Room 101')
})

it('recovers after a network error and links to the booking form and back', async () => {
  setup(true)
  fireEvent.click(await screen.findByText('Try again'))
  await screen.findByText('Eva Petrova')
  fireEvent.click(screen.getByRole('link', { name: 'New reservation' }))
  fireEvent.click(await screen.findByRole('link', { name: 'Cancel' }))
  await screen.findByText('Eva Petrova')
})

it('confirms an existing hold and keeps the original amount', async () => {
  const request = setup()
  fireEvent.click(await screen.findByText('Eva Petrova'))
  fireEvent.click(screen.getByText('Edit reservation'))
  await screen.findByText('Original room price retained')
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'confirmed' } })
  fireEvent.click(screen.getByText('Save changes'))
  await screen.findByText('Reservation saved')
  const call = request.mock.calls.find(([, init]) => init?.method === 'PATCH')
  expect(call?.[0]).toContain('/8/reservations/4/')
  expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
    status: 'confirmed', pending_deadline: null, version: 'v1', expected_total: '160.00',
  })
  fireEvent.click(screen.getByText('Back to reservations'))
  await screen.findByText('Eva Petrova')
})

it('blocks typed past arrivals before checking availability and accepts today', async () => {
  const request = setup()
  fireEvent.click(await screen.findByText('New reservation'))
  const arrival = await screen.findByLabelText(/Arrival/)
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sofia' }).format(new Date())
  expect(arrival.getAttribute('min')).toBe(today)
  fireEvent.change(arrival, { target: { value: '2000-01-01' } })
  fireEvent.change(screen.getByLabelText(/Departure/), { target: { value: '2099-01-01' } })
  await screen.findByText('Arrival cannot be in the past.')
  expect(request.mock.calls.some(([url]) => url.includes('/availability/'))).toBe(false)
  fireEvent.change(arrival, { target: { value: today } })
  await screen.findByRole('option', { name: /101/ })
})

it('requires confirmation, then refreshes the booking history', async () => {
  const request = setup()
  fireEvent.click(await screen.findByText('Eva Petrova'))
  fireEvent.click(screen.getByText('Cancel reservation'))
  expect(screen.getByRole('dialog').textContent).toContain('Room 101')
  fireEvent.click(screen.getByText('Keep reservation'))
  expect(request.mock.calls.some(([url]) => url.endsWith('/cancel/'))).toBe(false)
  fireEvent.click(screen.getByText('Cancel reservation'))
  fireEvent.click(screen.getByText('Confirm cancellation'))
  await screen.findByText('Original price')
  const call = request.mock.calls.find(([url]) => url.endsWith('/8/reservations/4/cancel/'))
  expect(call?.[1]?.method).toBe('POST')
  expect(JSON.parse(String(call?.[1]?.body))).toEqual({ version: 'v1' })
  fireEvent.click(screen.getByText('Eva Petrova'))
  expect(screen.getByText(/Cancelled on/)).toBeTruthy()
  expect(screen.queryByText('Cancel reservation')).toBeNull()
  expect(screen.queryByText('Edit reservation')).toBeNull()
})

it('requires a refresh after a stale cancellation', async () => {
  setup(false, 409)
  fireEvent.click(await screen.findByText('Eva Petrova'))
  fireEvent.click(screen.getByText('Cancel reservation'))
  fireEvent.click(screen.getByText('Confirm cancellation'))
  await screen.findByText(/booking has changed/)
  fireEvent.click(screen.getByText('Refresh list'))
  await screen.findByText('Eva Petrova')
  expect(screen.queryByText(/Rooms released/)).toBeNull()
})

it('validates receipts and retries a deposit with the same request key', async () => {
  const request = setup()
  fireEvent.click(await screen.findByText('Eva Petrova'))
  fireEvent.click(screen.getByText('Record payment'))
  const amount = screen.getByLabelText('Amount (EUR)')
  for (const value of ['0', '-1', '10.001', '161']) {
    fireEvent.change(amount, { target: { value } })
    expect((screen.getByText('Save payment').closest('button')!).disabled).toBe(true)
  }
  expect(screen.getByRole('checkbox')).toBeTruthy()
  fireEvent.change(amount, { target: { value: '40,50' } })
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'deposit' } })
  fireEvent.change(screen.getByLabelText('Payment method'), { target: { value: 'card' } })
  fireEvent.change(screen.getByLabelText('Date received'), { target: { value: '2026-01-02' } })
  fireEvent.click(screen.getByText('Save payment'))
  fireEvent.click(await screen.findByText('Retry'))
  await screen.findByText('Deposit · Card')
  expect(screen.getByText(/119\.50/)).toBeTruthy()
  const payments = request.mock.calls.filter(([url]) => url.endsWith('/4/payments/'))
    .map(([, init]) => JSON.parse(String(init?.body)))
  expect(payments).toHaveLength(2)
  expect(payments[0]).toEqual({ version: 'v1', request_key: expect.any(String), amount: '40.50',
    kind: 'deposit', method: 'card', received_on: '2026-01-02' })
  expect(payments[1]).toEqual(payments[0])
})
