import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import OutstandingBalances from './OutstandingBalances'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const props = { hotelId: '8', onSignedOut: vi.fn(), onOpen: vi.fn(), paymentRevision: 0 }
const booking = {
  id: 1, guest: 'Ana Park', rooms: ['101', '102'], arrival: '2026-03-01', departure: '2026-03-03',
  status: 'checked_out', balance: '34.50', currency: 'EUR',
}

it('shows a single balance for both rooms and recovers when the last page disappears', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ count: 6, results: [booking], next: '?page=2' }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ count: 0, results: [] }))
  vi.stubGlobal('fetch', request)
  render(<OutstandingBalances {...props} language="en" />)
  expect(await screen.findByText('Ana Park')).toBeTruthy()
  expect(screen.getByText('101, 102')).toBeTruthy()
  expect(screen.getByText('Checked out')).toBeTruthy()
  expect(screen.getByText('€34.50')).toBeTruthy()
  fireEvent.click(screen.getByText('Next'))
  await screen.findByText('No outstanding balances.')
  expect(request.mock.calls[1][0]).toContain('/hotels/8/payments/outstanding/?page=2')
  expect(request.mock.calls[2][0]).toContain('?page=1')
})

it('resets to page one, keeps the filter after payment and restores all balances', async () => {
  const full = { count: 6, results: [booking], next: '?page=2' }
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json(full))
    .mockResolvedValueOnce(Response.json({ count: 6, results: [{ ...booking, guest: 'Pat Lee' }], previous: '?page=1' }))
    .mockResolvedValueOnce(Response.json({ count: 1, results: [booking] }))
    .mockResolvedValueOnce(Response.json({ count: 0, results: [] }))
    .mockResolvedValueOnce(Response.json(full))
  vi.stubGlobal('fetch', request)
  const { rerender } = render(<OutstandingBalances {...props} language="en" />)
  fireEvent.click(await screen.findByText('Next'))
  await screen.findByText('Pat Lee')
  const toggle = screen.getByRole('checkbox', { name: 'Checked out only' })
  fireEvent.click(toggle)
  await screen.findByText('Ana Park')
  expect(request.mock.calls[2][0]).toContain('?page=1&checked_out_only=true')
  rerender(<OutstandingBalances {...props} paymentRevision={1} language="en" />)
  await screen.findByText('No outstanding balances after checkout.')
  expect(request.mock.calls[3][0]).toBe(request.mock.calls[2][0])
  fireEvent.click(toggle)
  await screen.findByText('Next')
  expect(request.mock.calls[4][0]).toBe(request.mock.calls[0][0])
})

it('searches from page one and clears the name without losing the checkout filter', async () => {
  const full = { count: 6, results: [booking], next: '?page=2' }
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json(full))
    .mockResolvedValueOnce(Response.json(full))
    .mockResolvedValueOnce(Response.json({ count: 6, results: [{ ...booking, guest: 'Pat Lee' }] }))
    .mockResolvedValueOnce(Response.json({ count: 0, results: [] }))
    .mockResolvedValueOnce(Response.json(full))
  vi.stubGlobal('fetch', request)
  render(<OutstandingBalances {...props} language="en" />)
  await screen.findByText('Ana Park')
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(await screen.findByText('Next'))
  await screen.findByText('Pat Lee')
  const input = screen.getByRole('searchbox')
  fireEvent.change(input, { target: { value: 'Max' } })
  fireEvent.change(input, { target: { value: ' Max O’Neil ' } })
  await screen.findByText(/No outstanding balances match/)
  expect(request.mock.calls[3][0]).toContain('?page=1&checked_out_only=true&guest=Max+O%E2%80%99Neil')
  fireEvent.click(screen.getByLabelText('Clear guest search'))
  await screen.findByText('Ana Park')
  expect(request.mock.calls[4][0]).toBe(request.mock.calls[1][0])
})

it('offers a Bulgarian retry and shows in-house guests', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ count: 1, results: [{ ...booking, status: 'checked_in' }] })))
  render(<OutstandingBalances {...props} language="bg" />)
  fireEvent.click(await screen.findByText('Опитайте отново'))
  expect(await screen.findByText('Настанени')).toBeTruthy()
})
