import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import PaymentHistory from './PaymentHistory'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const props = { hotelId: '8', onSignedOut: vi.fn(), onOpen: vi.fn() }
const receipt = {
  id: 1, reservation_id: 7, guest: 'Ana Park', rooms: ['101', '102'], kind: 'deposit', amount: '45.60',
  currency: 'EUR', method: 'bank_transfer', received_on: '2026-03-01',
}

it('lists a deposit once and requests the next page for the same hotel', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ total: '91.20', currency: 'EUR', results: [receipt], next: '?page=2' }))
    .mockResolvedValueOnce(Response.json({ total: '91.20', currency: 'EUR', results: [{ ...receipt, guest: 'Anna Lee', kind: 'payment' }], previous: '?page=1' }))
  vi.stubGlobal('fetch', request)
  render(<PaymentHistory {...props} language="en" />)
  expect(await screen.findByText('Ana Park')).toBeTruthy()
  expect(screen.getByText('€91.20')).toBeTruthy()
  expect(screen.getByText('101, 102')).toBeTruthy()
  expect(screen.getByText('€45.60')).toBeTruthy()
  expect(screen.getByText('Deposit')).toBeTruthy()
  expect(screen.getByRole('cell', { name: 'Bank transfer' })).toBeTruthy()
  fireEvent.click(screen.getByText('Next'))
  expect(await screen.findByText('Anna Lee')).toBeTruthy()
  expect(screen.getByText('€91.20')).toBeTruthy()
  expect(screen.queryByText('Deposit')).toBeNull()
  expect(request.mock.calls[1][0]).toContain('/hotels/8/payments/?page=2')
})

it('applies a guest name across pages and clears it with the history filters', async () => {
  const request = vi.fn(async (url: string) => {
    const filtered = url.includes('guest=')
    const second = url.includes('page=2')
    return Response.json({
      total: filtered ? '91.20' : '120.00', currency: 'EUR',
      results: [{ ...receipt, guest: second ? 'Ana Park' : filtered ? 'Ana Parks' : 'Sam Lee' }],
      next: second ? null : '?page=2', previous: second ? '?page=1' : null,
    })
  })
  vi.stubGlobal('fetch', request)
  render(<PaymentHistory {...props} language="en" />)
  await screen.findByText('Sam Lee')
  const input = screen.getByLabelText('Guest name')
  fireEvent.change(input, { target: { value: '  Ana Park  ' } })
  expect(request).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Apply'))
  await screen.findByText('Ana Parks')
  expect(screen.getByText('€91.20')).toBeTruthy()
  fireEvent.click(screen.getByText('Next'))
  await screen.findByText('Ana Park')
  expect(request.mock.calls[2][0]).toContain('?page=2&guest=Ana+Park')
  fireEvent.click(screen.getByText('Clear'))
  await screen.findByText('Sam Lee')
  expect((input as HTMLInputElement).value).toBe('')
})

it('exports applied filters without a page number and recovers from download errors', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:payments' }
    static revokeObjectURL() {}
  })
  let attempts = 0
  const request = vi.fn(async (url: string) => {
    if (url.includes('/export/')) {
      if (++attempts === 1) return new Response(null, { status: 500 })
      return new Response('Payment ID,Guest', { headers: { 'Content-Type': 'text/csv; charset=utf-8' } })
    }
    return Response.json({ total: '45.60', currency: 'EUR', results: [receipt] })
  })
  vi.stubGlobal('fetch', request)
  render(<PaymentHistory {...props} language="en" />)
  await screen.findByText('Ana Park')
  const button = screen.getByRole('button', { name: 'Export CSV' }) as HTMLButtonElement
  fireEvent.change(screen.getByLabelText('Guest name'), { target: { value: 'Ana Park' } })
  fireEvent.change(screen.getByLabelText('Payment type'), { target: { value: 'deposit' } })
  expect(button.disabled).toBe(true)
  fireEvent.click(screen.getByText('Apply'))
  await screen.findByText('Filtered total')
  fireEvent.click(button)
  await screen.findByRole('alert')
  expect(click).not.toHaveBeenCalled()
  fireEvent.click(button)
  await waitFor(() => expect(click).toHaveBeenCalledOnce())
  expect(request.mock.calls.at(-1)?.[0]).toContain('/hotels/8/payments/export/?kind=deposit&guest=Ana+Park&language=en')
  expect(click.mock.instances[0]).toHaveProperty('download', 'roomwise-payments-8.csv')
})

it('filters by refunds and shows the negative net total', async () => {
  const refund = { ...receipt, kind: 'refund', refunded_on: '2026-03-02' }
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ total: '45.60', currency: 'EUR', results: [receipt] }))
    .mockResolvedValueOnce(Response.json({ total: '-45.60', refunded: '45.60', currency: 'EUR', results: [refund] }))
  vi.stubGlobal('fetch', request)
  render(<PaymentHistory {...props} language="en" />)
  await screen.findByText('Ana Park')
  fireEvent.change(screen.getByLabelText('Payment type'), { target: { value: 'refund' } })
  fireEvent.click(screen.getByText('Apply'))
  await screen.findByText('Net received')
  expect(request.mock.calls[1][0]).toContain('kind=refund')
  expect(screen.getAllByText('-€45.60')).toHaveLength(2)
})

it('applies payment type with a method and clears both filters', async () => {
  const request = vi.fn(async (url: string) => {
    const kind = new URL(url, 'http://localhost').searchParams.get('kind')
    return Response.json({
      total: kind === 'deposit' ? '45.60' : kind === 'payment' ? '50.00' : '95.60',
      currency: 'EUR', results: [],
    })
  })
  vi.stubGlobal('fetch', request)
  render(<PaymentHistory {...props} language="en" />)
  await screen.findByText('€95.60')
  const type = screen.getByLabelText('Payment type') as HTMLSelectElement
  fireEvent.change(screen.getByLabelText('Payment method'), { target: { value: 'cash' } })
  fireEvent.change(type, { target: { value: 'deposit' } })
  expect(request).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Apply'))
  await screen.findByText('€45.60')
  expect(request.mock.calls[1][0]).toContain('method=cash&kind=deposit')
  fireEvent.change(type, { target: { value: 'payment' } })
  fireEvent.click(screen.getByText('Apply'))
  await screen.findByText('€50.00')
  fireEvent.click(screen.getByText('Clear'))
  await screen.findByText('€95.60')
  expect(type.value).toBe('')
  expect(request.mock.calls[3][0]).toBe(request.mock.calls[0][0])
})

it('validates dates, resets pagination, retains the range on Next and clears it', async () => {
  const request = vi.fn().mockImplementation(async (url: string) => {
    const second = url.includes('page=2')
    return Response.json({
      total: url.includes('method=') ? '154.20' : '240.70', currency: 'EUR',
      results: [{ ...receipt, guest: second ? 'Second' : url.includes('start=') ? 'Filtered' : 'First' }],
      next: second ? null : '?page=2', previous: second ? '?page=1' : null,
    })
  })
  vi.stubGlobal('fetch', request)
  render(<PaymentHistory {...props} language="en" />)
  fireEvent.click(await screen.findByText('Next'))
  await screen.findByText('Second')
  fireEvent.change(screen.getByLabelText('Payment method'), { target: { value: 'bank_transfer' } })
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-03-01' } })
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-02-28' } })
  expect(screen.getByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByText('Apply'))
  expect(request).toHaveBeenCalledTimes(2)
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-03-01' } })
  fireEvent.click(screen.getByText('Apply'))
  await screen.findByText('Filtered')
  expect(screen.getByText('Filtered total')).toBeTruthy()
  expect(screen.getByText('€154.20')).toBeTruthy()
  expect(request.mock.calls[2][0]).toContain('?page=1&start=2026-03-01&end=2026-03-01&method=bank_transfer')
  fireEvent.click(screen.getByText('Next'))
  await screen.findByText('Second')
  expect(request.mock.calls[3][0]).toContain('?page=2&start=2026-03-01&end=2026-03-01&method=bank_transfer')
  fireEvent.change(screen.getByLabelText('Payment method'), { target: { value: '' } })
  fireEvent.click(screen.getByText('Apply'))
  await screen.findByText('Filtered')
  expect(request.mock.calls[4][0]).toMatch(/page=1&start=2026-03-01&end=2026-03-01$/)
  fireEvent.click(screen.getByText('Clear'))
  await screen.findByText('First')
  expect(screen.getByText('Total received')).toBeTruthy()
  expect(screen.getByText('€240.70')).toBeTruthy()
  expect(request.mock.calls[5][0]).toMatch(/payments\/\?page=1$/)
})

it('supports a method alone and switches back to all methods', async () => {
  const request = vi.fn(async () => Response.json({ total: '0.00', currency: 'EUR', results: [] }))
  vi.stubGlobal('fetch', request)
  render(<PaymentHistory {...props} language="bg" />)
  await screen.findByText('Все още няма записани плащания.')
  expect(screen.getByText(/^0,00/)).toBeTruthy()
  const select = screen.getByLabelText('Начин на плащане')
  fireEvent.change(select, { target: { value: 'cash' } })
  fireEvent.click(screen.getByText('Приложи'))
  await screen.findByText('Няма плащания по избраните критерии.')
  expect(request).toHaveBeenLastCalledWith(expect.stringContaining('?page=1&method=cash'), expect.anything())
  fireEvent.change(select, { target: { value: '' } })
  fireEvent.click(screen.getByText('Приложи'))
  await screen.findByText('Все още няма записани плащания.')
  expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/payments\/\?page=1$/), expect.anything())
})

it('recovers from a history error and shows the empty state in Bulgarian', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ total: '0.00', currency: 'EUR', results: [] })))
  render(<PaymentHistory {...props} language="bg" />)
  fireEvent.click(await screen.findByText('Опитайте отново'))
  expect(await screen.findByText('Все още няма записани плащания.')).toBeTruthy()
})
