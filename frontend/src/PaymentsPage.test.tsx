import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import PaymentsPage from './PaymentsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const props = { hotelId: '8', dashboardHref: '?hotel=8', onSignedOut: vi.fn() }
const housekeeping = { clean: 1, dirty: 0, cleaning: 0, out_of_service: 0 }
const statistics = {
  currency: 'EUR', net_received_today: '12.30', received_this_month: '144.75',
  outstanding: '100.00', unpaid_after_checkout: '25.00',
}

it('shows the selected hotel totals without adding departed debt twice', async () => {
  const request = vi.fn().mockResolvedValue(Response.json({ housekeeping, statistics }))
  vi.stubGlobal('fetch', (url: string) => url.includes('/payments/')
    ? Promise.resolve(Response.json({ results: [], count: 0, total: '0.00', currency: 'EUR' })) : request(url))
  render(<PaymentsPage {...props} language="en" />)
  expect(screen.getAllByRole('definition')[0].textContent).toBe('')
  expect(await screen.findByText('€12.30')).toBeTruthy()
  expect(screen.getByText('€144.75')).toBeTruthy()
  expect(screen.getByText('€100.00')).toBeTruthy()
  expect(screen.getByText('€25.00')).toBeTruthy()
  expect(request.mock.calls[0][0]).toContain('/hotels/8/dashboard/')
})

it('records partial and final payments from the balance row without resetting history filters', async () => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  const stay = { arrival: '2026-03-01', departure: '2026-03-03', status: 'checked_out' }
  const row = { ...stay, id: 7, guest: 'Ana Park', rooms: ['101'], currency: 'EUR' }
  let due = 100
  const historyRequests: string[] = []
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    const balance = due.toFixed(2)
    if (url.endsWith('auth/csrf/')) return Response.json({ csrfToken: 'token' })
    if (url.endsWith('/dashboard/')) return Response.json({
      housekeeping, statistics: { ...statistics, outstanding: balance, unpaid_after_checkout: balance },
    })
    if (url.includes('/payments/outstanding/')) return Response.json({
      count: due ? 1 : 0, results: due ? [{ ...row, balance }] : [],
    })
    if (url.endsWith('/reservations/7/payments/')) {
      const body = JSON.parse(String(init?.body))
      expect(body.version).toBe('v' + due)
      due -= Number(body.amount)
      return Response.json({ id: 7 }, { status: 201 })
    }
    if (url.endsWith('/reservations/7/')) return Response.json({
      id: 7, first_name: 'Ana', last_name: 'Park', phone: '123', rooms: [{ ...stay, assignment_id: 1, number: '101' }],
      total: '100.00', currency: 'EUR', version: 'v' + due,
      payment: { status: due === 100 ? 'unpaid' : 'partially_paid', outstanding: balance,
        received: String(100 - due), excess: '0.00', receipts: [] },
    })
    historyRequests.push(url)
    return Response.json({ results: [], count: 0, total: (100 - due).toFixed(2), currency: 'EUR' })
  })
  vi.stubGlobal('fetch', request)
  render(<PaymentsPage {...props} language="en" />)
  fireEvent.change(screen.getByLabelText('Payment method'), { target: { value: 'cash' } })
  fireEvent.click(screen.getByText('Apply'))
  for (const amount of ['40', '60']) {
    fireEvent.click(await screen.findByText('Ana Park'))
    fireEvent.click(await screen.findByText('Record payment'))
    fireEvent.change(screen.getByLabelText('Amount (EUR)'), { target: { value: amount } })
    fireEvent.click(screen.getByText('Save payment'))
    await screen.findByText('Payment recorded for reservation #7')
    if (amount === '40') {
      const table = screen.getByRole('table', { name: 'Outstanding balances' })
      expect(await within(table).findByText('€60.00')).toBeTruthy()
    }
  }
  expect(await screen.findByText('No outstanding balances.')).toBeTruthy()
  expect(await screen.findByText('€100.00')).toBeTruthy()
  expect(screen.getAllByText('€0.00')).toHaveLength(2)
  expect(historyRequests.at(-1)).toContain('method=cash')
})

it('opens a refund independently from a receipt with the same ID and shows negative net totals', async () => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  const refund = {
    id: 8, reservation_id: 7, guest: 'Ana Park', rooms: ['101'], amount: '50.00',
    kind: 'refund', currency: 'EUR', method: 'cash', refunded_on: '2026-03-02',
  }
  const receipt = { ...refund, amount: '100.00', kind: 'payment', received_on: '2026-03-01' }
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/dashboard/')) return Response.json({
      housekeeping, statistics: { ...statistics, net_received_today: '-50.00' },
    })
    if (url.includes('/outstanding/')) return Response.json({ count: 0, results: [] })
    if (url.endsWith('/reservations/7/')) return Response.json({
      id: 7, first_name: 'Ana', last_name: 'Park', rooms: [], total: '50.00', currency: 'EUR',
      payment: { status: 'fully_paid', received: '50.00', refunded: '50.00', outstanding: '0.00',
        excess: '0.00', receipts: [receipt], refunds: [{ ...refund, notes: 'Early departure' }] },
    })
    return Response.json({ total: '-50.00', refunded: '50.00', currency: 'EUR', results: [refund] })
  }))
  render(<PaymentsPage {...props} language="en" />)
  const button = await screen.findByRole('button', { name: 'View refund #8 · Ana Park' })
  expect(screen.getAllByText('-€50.00')).toHaveLength(3)
  fireEvent.click(button)
  const details = within(await screen.findByRole('dialog'))
  expect(await details.findByText('Selected refund #8')).toBeTruthy()
  expect(details.getByText('Early departure')).toBeTruthy()
  expect(details.getByText('€100.00')).toBeTruthy()
  expect(details.queryByText('Selected payment #8')).toBeNull()
  expect(details.queryByText('Record refund')).toBeNull()
})

it('opens a specific receipt on a settled reservation and preserves the filtered history page', async () => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  const receipt = {
    id: 33, reservation_id: 7, guest: 'Ana Park', rooms: ['101'], amount: '25.00',
    kind: 'deposit', currency: 'EUR', method: 'cash', received_on: '2026-03-01',
  }
  const other = { ...receipt, id: 34, amount: '75.00', kind: 'payment' }
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/dashboard/')) return Response.json({ housekeeping, statistics })
    if (url.includes('/outstanding/')) return Response.json({ count: 0, results: [] })
    if (url.endsWith('/reservations/7/')) return Response.json({
      id: 7, first_name: 'Ana', last_name: 'Park', rooms: [], total: '100.00', currency: 'EUR',
      payment: { status: 'fully_paid', received: '100.00', outstanding: '0.00', excess: '0.00', receipts: [other, receipt] },
    })
    const second = url.includes('page=2&guest=Park')
    return Response.json({ total: '100.00', currency: 'EUR', results: [second ? receipt : other],
      next: second ? null : '?page=2', previous: second ? '?page=1' : null })
  }))
  render(<PaymentsPage {...props} language="en" />)
  fireEvent.change(screen.getByLabelText('Guest name'), { target: { value: 'Park' } })
  fireEvent.click(screen.getByText('Apply'))
  fireEvent.click(await screen.findByText('Next'))
  fireEvent.click(await screen.findByRole('button', { name: 'View payment #33 · Ana Park' }))
  const details = within(await screen.findByRole('dialog', { name: 'Reservation #7' }))
  expect(await details.findByText('Fully paid')).toBeTruthy()
  expect(details.getByText('Selected payment #33')).toBeTruthy()
  expect(details.getByText('€75.00')).toBeTruthy()
  expect(details.queryByText('Record payment')).toBeNull()
  fireEvent.click(details.getByLabelText('Close'))
  expect(screen.getByDisplayValue('Park')).toBeTruthy()
  expect(screen.getByText('Page 2')).toBeTruthy()
})

it('offers a retry for missing totals and displays real zero amounts in Bulgarian', async () => {
  const dashboard = vi.fn()
    .mockResolvedValueOnce(Response.json({ housekeeping, statistics: {} }))
    .mockResolvedValueOnce(Response.json({ housekeeping, statistics: { ...statistics, unpaid_after_checkout: '0.00' } }))
  vi.stubGlobal('fetch', (url: string) => url.includes('/payments/')
    ? Promise.resolve(Response.json({ results: [], count: 0, total: '0.00', currency: 'EUR' })) : dashboard())
  render(<PaymentsPage {...props} language="bg" />)
  fireEvent.click(await screen.findByText('Опитайте отново'))
  expect(await screen.findByText(/^0,00/)).toBeTruthy()
  expect(screen.getByText('Неплатени след напускане')).toBeTruthy()
})
