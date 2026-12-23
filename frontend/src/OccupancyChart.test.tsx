import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import OccupancyChart from './OccupancyChart'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('uses hotel-local dates across New Year and distinguishes zero from missing counts', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2027-01-01T22:30:00Z'))
  render(<OccupancyChart language="en" timeZone="Europe/Sofia"
    today={{ occupied: 0, in_service: 12 }}
    history={{
      '2026-12-27': { occupied: 2, in_service: 3 },
      '2027-01-01': { occupied: 0, in_service: 0 },
    }} />)
  const days = screen.getAllByRole('listitem')
  expect(days).toHaveLength(7)
  expect(days[0].textContent).toContain('66.7%')
  expect(days[6].querySelector('time')?.dateTime).toBe('2027-01-02')
  expect(days[6].textContent).toContain('0%')
  expect(screen.getByText('Live')).toBeTruthy()
  expect(screen.getAllByText('—')).toHaveLength(5)
})

it('shows a translated empty state until check-in counts exist', () => {
  const view = render(<OccupancyChart language="bg" today={{ occupied: null, in_service: 10 }} />)
  expect(screen.getByText(/когато има данни/)).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()
  view.rerender(<OccupancyChart language="bg" today={{ occupied: 2, in_service: 7 }} />)
  expect(screen.getByText(/28,6/)).toBeTruthy()
  expect(screen.getByText('Сега')).toBeTruthy()
})
