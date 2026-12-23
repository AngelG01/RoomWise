import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Dashboard from './Dashboard'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('switches between room schedules and shows empty departures', async () => {
  const stay = { id: 1, name: 'Ana Park', room: 'Suite A', arrival: '2026-12-23', departure: '2026-12-24' }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    housekeeping: { clean: 1, dirty: 0, cleaning: 0, out_of_service: 0 },
    schedule: { arrivals: [stay], departures: [], upcoming: [{ ...stay, id: 2, name: 'Eva Park', arrival: '2026-12-24', departure: '2026-12-25' }] },
    in_house: [], activity: [],
  })))
  render(<Dashboard hotelId="8" language="en" hrefFor={id => id} onSignedOut={vi.fn()} />)
  const schedule = within(screen.getByRole('region', { name: 'Stay schedule' }))
  await schedule.findByText('Ana Park')
  fireEvent.click(schedule.getByRole('button', { name: 'Departures 0' }))
  expect(schedule.getByText('No rooms scheduled.')).toBeTruthy()
  fireEvent.click(schedule.getByRole('button', { name: 'Upcoming 1' }))
  expect(schedule.getByText('Eva Park')).toBeTruthy()
  expect(schedule.getByText('25 Dec')).toBeTruthy()
})

it('checks out an occupied room from the dashboard, adjusts the balance and reloads the stay list', async () => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  let departed = false
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/csrf/')) return Response.json({ csrfToken: 'test' })
    if (url.endsWith('/hotels/8/reservations/42/check-out/') && init?.method === 'POST') {
      departed = true
      return new Response(null, { status: 204 })
    }
    if (url.includes('/reservations/?')) return Response.json({ next: null, results: departed ? [] : [{
      id: 42, first_name: 'Eva', last_name: 'Park', version: 'v1', phone: '123456', currency: 'EUR',
      total: '300.00', payment: { status: 'deposit', received: '80.00', outstanding: '220.00', excess: '0.00' },
      rooms: [
        { assignment_id: 17, number: '101', status: 'checked_in', arrival: '2026-12-22', departure: '2026-12-24',
          agreed_amount: '200.00', early_charge: '100.00' },
        { assignment_id: 18, number: '102', status: 'checked_out', charge: '100.00' },
      ],
    }] })
    return Response.json({
      time_zone: 'Europe/Sofia', housekeeping: { clean: departed ? 0 : 1, dirty: departed ? 1 : 0, cleaning: 0, out_of_service: 0 },
      statistics: { currency: 'EUR', in_service: 1, occupied: departed ? 0 : 1, available: departed ? 1 : 0 },
      in_house: departed ? [] : [{ id: 17, name: 'Eva Park', room: '101', departure: '2026-12-24' }], activity: [],
    })
  })
  vi.stubGlobal('fetch', request)
  render(<Dashboard hotelId="8" language="en" hrefFor={id => id} onSignedOut={vi.fn()} />)
  await screen.findByText('Eva Park')
  fireEvent.click(screen.getByRole('button', { name: 'Check out' }))
  const picker = within(screen.getByRole('dialog', { name: 'Choose a reservation' }))
  await picker.findByText('Eva Park · #42')
  expect(request.mock.calls.some(([url]) => url.endsWith('/hotels/8/reservations/?status=checked_in&page=1'))).toBe(true)
  expect(picker.queryByText(/Room 102/)).toBeNull()
  fireEvent.click(picker.getByRole('button', { name: 'Check out' }))
  const checkout = within(screen.getByRole('dialog', { name: /Check out · #42/ }))
  expect(checkout.getByText('€220.00')).toBeTruthy()
  fireEvent.change(checkout.getByLabelText('Early departure charge'), { target: { value: 'actual' } })
  expect(checkout.getByText('€120.00')).toBeTruthy()
  const submit = checkout.getByRole('button', { name: 'Confirm checkout' })
  expect(submit.hasAttribute('disabled')).toBe(true)
  fireEvent.click(checkout.getByRole('checkbox'))
  fireEvent.click(submit)
  await screen.findByText('Checkout complete.')
  await screen.findByText('No guests currently checked in.')
  expect(screen.getByText('0 of 1 rooms')).toBeTruthy()
  const post = request.mock.calls.find(([url]) => url.endsWith('/check-out/'))
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({
    version: 'v1', payment_reviewed: true, departures: [{ assignment_id: 17, basis: 'actual', amount: '100.00' }],
  })
  fireEvent.click(screen.getByRole('button', { name: 'Check out' }))
  await screen.findByText('No guests are currently checked in.')
})

function openArrivals(fail = false) {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  let arrived = false
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/csrf/')) return Response.json({ csrfToken: 'test' })
    if (url.endsWith('/reservations/42/check-in/') && init?.method === 'POST') {
      arrived = true
      return new Response(null, { status: 204 })
    }
    if (url.includes('/reservations/?')) {
      if (fail) {
        fail = false
        return new Response(null, { status: 500 })
      }
      if (url.includes('page=2')) return Response.json({ next: null, results: [] })
      return Response.json({ next: 'page2', results: [{
        id: 42, first_name: 'Eva', last_name: 'Park', version: 'v1', phone: '123456',
        rooms: [
          { assignment_id: 17, number: '101', check_in: 'dirty', arrival: '2026-12-22', departure: '2026-12-24' },
          { assignment_id: 18, number: '102', check_in: 'occupied' },
        ],
      }] })
    }
    return Response.json({
      time_zone: 'Pacific/Kiritimati', housekeeping: { clean: 1, dirty: 1, cleaning: 0, out_of_service: 0 },
      statistics: { currency: 'EUR', in_service: 2, occupied: arrived ? 1 : 0, available: 0 },
      in_house: arrived ? [{ id: 17, name: 'Eva Park', room: '101', departure: '2026-12-24' }] : [], activity: [],
    })
  })
  vi.stubGlobal('fetch', request)
  render(<Dashboard hotelId="8" timeZone="Pacific/Kiritimati" language="en" hrefFor={id => id} onSignedOut={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Check in' }))
  return request
}

it('checks in from the dashboard after dirty room approval and refreshes the guest list', async () => {
  const request = openArrivals()
  const arrivals = within(screen.getByRole('dialog', { name: 'Choose a reservation' }))
  await arrivals.findByText('Eva Park · #42')
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Pacific/Kiritimati' }).format(new Date())
  expect(request.mock.calls.some(([url]) => url.endsWith('/hotels/8/reservations/?date=' + day + '&status=confirmed&page=1'))).toBe(true)
  expect(arrivals.getByText(/Previous guest still checked in/)).toBeTruthy()
  expect(arrivals.getByText('Dirty room')).toBeTruthy()
  fireEvent.click(arrivals.getByRole('button', { name: 'Check in' }))
  const confirm = within(screen.getByRole('dialog', { name: 'Check in' }))
  const submit = confirm.getByRole('button', { name: 'Confirm check-in' })
  expect(submit.hasAttribute('disabled')).toBe(true)
  fireEvent.click(confirm.getByRole('checkbox'))
  fireEvent.click(submit)
  await screen.findByText('Check-in complete.')
  await screen.findByText('Eva Park')
  expect(screen.getByText('1 of 2 rooms')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  const post = request.mock.calls.find(([url]) => url.endsWith('/check-in/'))
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({ version: 'v1', assignment_ids: [17], dirty_overrides: [17] })
})

it('can retry loading, page through arrivals and close without checking anyone in', async () => {
  const request = openArrivals(true)
  fireEvent.click(await screen.findByText('Try again'))
  fireEvent.click(await screen.findByText('Next'))
  await screen.findByText(/No confirmed reservations/)
  fireEvent.click(screen.getByText('Previous'))
  await screen.findByText('Eva Park · #42')
  fireEvent.click(screen.getByText('Close'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(request.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
})

it('refreshes revenue and outstanding balances after a payment in another tab', async () => {
  let received = '0.00'
  let outstanding = '200.00'
  let todayCents = 0
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    time_zone: 'Europe/Sofia',
    housekeeping: { clean: 1, dirty: 0, cleaning: 0, out_of_service: 0 },
    statistics: { currency: 'EUR', in_service: 1, occupied: 0, available: 1,
      net_received_today: received, outstanding },
    revenue: { month: '2026-12', daily_cents: [1001, 0, todayCents] },
    in_house: [], activity: [],
  })))
  render(<Dashboard hotelId="1" language="en" hrefFor={id => '?' + id} onSignedOut={vi.fn()} />)
  await screen.findByText('€10.01', { selector: 'strong' })
  expect(screen.getByText('€0', { selector: 'dd span' })).toBeTruthy()
  expect(screen.getByText('€200')).toBeTruthy()
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain('€0')
  received = '150.95'
  todayCents = 15095
  outstanding = '49.05'
  fireEvent.focus(window)
  await screen.findByText('€150.95')
  expect(screen.getByText('€160.96', { selector: 'strong' })).toBeTruthy()
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain('€150.95')
  expect(screen.getByText('€49.05')).toBeTruthy()
  expect(screen.queryByText('€200', { selector: 'dd span' })).toBeNull()
})

it('shows checked-in guests, then updates occupancy and activity after checkout in another tab', async () => {
  let checkedIn = true
  const room = { id: 8, room: 'Garden', name: 'Ana Park' }
  const arrival = { ...room, event: 'checked_in_at', at: '2026-12-22T08:30:00Z' }
  const departure = { ...room, event: 'checked_out_at', at: '2026-12-22T11:00:00Z' }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    time_zone: 'Europe/Sofia',
    housekeeping: { clean: 2, dirty: 0, cleaning: 0, out_of_service: 0 },
    statistics: { currency: 'EUR', in_service: 2, occupied: checkedIn ? 1 : 0, available: checkedIn ? 1 : 2,
      net_received_today: null, outstanding: null },
    local_date: '2026-12-22',
    occupancy_history: {
      '2026-12-20': { occupied: 0, in_service: 3 },
      '2026-12-21': { occupied: 2, in_service: 3 },
    },
    in_house: checkedIn ? [{ ...room, departure: '2026-12-23' }] : [],
    activity: checkedIn ? [arrival] : [departure, arrival],
  })))
  render(<Dashboard hotelId="1" language="en" hrefFor={id => '?' + id} onSignedOut={vi.fn()} />)
  const guests = within(await screen.findByRole('region', { name: 'Checked-in guests' }))
  const chart = within(screen.getByRole('region', { name: 'Occupancy' }))
  expect(chart.getByText('66.7%')).toBeTruthy()
  expect(chart.getByText('50%')).toBeTruthy()
  expect(chart.getByText('0%')).toBeTruthy()
  expect(chart.getAllByText('—')).toHaveLength(4)
  expect(chart.getAllByRole('listitem')[6].querySelector('time')?.dateTime).toBe('2026-12-22')
  expect(guests.getByText('Ana Park')).toBeTruthy()
  expect(guests.getByText('Room Garden')).toBeTruthy()
  expect(screen.getAllByText(/1 of 2 rooms/).length).toBeGreaterThan(0)
  expect(screen.getByText('Guest checked in')).toBeTruthy()
  expect(screen.getByText(/10:30/)).toBeTruthy()
  checkedIn = false
  fireEvent.focus(window)
  await screen.findByText('No guests currently checked in.')
  expect(guests.queryByText('Ana Park')).toBeNull()
  expect(chart.getByText('66.7%')).toBeTruthy()
  expect(chart.getAllByText('0%')).toHaveLength(2)
  expect(screen.getByText('Guest checked out')).toBeTruthy()
})
