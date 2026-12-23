import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import DashboardStats from './DashboardStats'

afterEach(cleanup)

const stats = {
  in_service: 24, occupied: 18, available: 3, currency: 'EUR',
  net_received_today: '-123.45', outstanding: '0.00',
}

it('formats distinct availability, occupancy, refunds and zero balances', () => {
  render(<DashboardStats language="en" stats={stats} />)
  expect(screen.getByText('75%')).toBeTruthy()
  expect(screen.getByText('18 of 24 rooms')).toBeTruthy()
  expect(screen.getByText('3')).toBeTruthy()
  expect(screen.getByText('-€123.45')).toBeTruthy()
  expect(screen.getByText('€0')).toBeTruthy()
})

it('shows unavailable occupancy without a denominator and keeps actual zero availability', () => {
  render(<DashboardStats language="en" stats={{
    ...stats, in_service: 0, occupied: null, available: 0, outstanding: null, net_received_today: null,
  }} />)
  expect(screen.getByText('Rooms in service: 0')).toBeTruthy()
  expect(screen.getByText('0')).toBeTruthy()
  expect(screen.getAllByText('—')).toHaveLength(3)
})

it('uses Bulgarian formatting and rounds occupancy to one decimal place', () => {
  render(<DashboardStats language="bg" stats={{ ...stats, in_service: 7, occupied: 2 }} />)
  expect(screen.getByText(/28,6/)).toBeTruthy()
  expect(screen.getByText(/123,45/)).toBeTruthy()
})
