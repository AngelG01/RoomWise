import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import RevenueChart from './RevenueChart'

afterEach(cleanup)

it('distinguishes missing data from one day with zero receipts', () => {
  const view = render(<RevenueChart language="en" currency="EUR" />)
  expect(screen.getByText('Revenue data unavailable.')).toBeTruthy()
  expect(screen.queryByRole('slider')).toBeNull()
  view.rerender(<RevenueChart language="en" currency="EUR" series={{ month: '2026-12', dailyCents: [0] }} />)
  expect(screen.getByText('€0', { selector: 'strong' })).toBeTruthy()
  fireEvent.focus(screen.getByRole('slider'))
  expect(screen.getByRole('tooltip').textContent).toContain('€0')
})

it('includes refunds and zero days and translates the selected day', () => {
  const series = { month: '2026-12', dailyCents: [10000, 0, -2500] }
  const view = render(<RevenueChart language="en" currency="EUR" series={series} />)
  expect(screen.getByText('€75', { selector: 'strong' })).toBeTruthy()
  const slider = screen.getByRole('slider')
  fireEvent.focus(slider)
  expect(screen.getByRole('tooltip').textContent).toContain('-€25')
  fireEvent.change(slider, { target: { value: '1' } })
  expect(slider.getAttribute('aria-valuetext')).toContain('€0')
  view.rerender(<RevenueChart language="bg" currency="EUR" series={series} />)
  const date = new Intl.DateTimeFormat('bg-BG', { day: 'numeric', month: 'short' }).format(new Date(2026, 11, 2))
  expect(screen.getByRole('tooltip').textContent).toContain(date)
  fireEvent.blur(slider)
  expect(screen.queryByRole('tooltip')).toBeNull()
})
