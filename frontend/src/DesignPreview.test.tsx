import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import DesignPreview from './DesignPreview'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('restores the preview action after the simulated wait', () => {
  vi.useFakeTimers()
  render(<DesignPreview />)
  const action = screen.getByRole('button', { name: 'New reservation' })
  fireEvent.click(action)
  expect(action.getAttribute('aria-busy')).toBe('true')
  act(() => vi.advanceTimersByTime(1500))
  expect(action.hasAttribute('disabled')).toBe(false)
  expect(action.getAttribute('aria-busy')).toBe('false')
})

it('pairs the six English and Bulgarian type samples and links back to the app', () => {
  render(<DesignPreview />)
  const container = screen.getByRole('region', { name: 'Typography · Inter' })

  expect(container.querySelectorAll('[lang="en"]')).toHaveLength(6)
  expect(container.querySelectorAll('[lang="bg"]')).toHaveLength(6)
  expect(screen.getByText('Свободни стаи').className).toBe(screen.getByText('Available rooms').className)
  expect(screen.getByRole('link', { name: /Check connection/ }).getAttribute('href')).toBe('/')
})

it('shows all thirteen statuses in both languages with matching colors', () => {
  render(<DesignPreview />)
  const preview = screen.getByRole('region', { name: 'Status badges' })
  const english = preview.querySelectorAll('[lang="en"]')
  const bulgarian = preview.querySelectorAll('[lang="bg"]')
  expect(english).toHaveLength(13)
  expect(bulgarian).toHaveLength(13)
  expect(new Set(Array.from(english, badge => badge.textContent)).size).toBe(13)
  expect(new Set(Array.from(bulgarian, badge => badge.textContent)).size).toBe(13)
  english.forEach((badge, index) => {
    expect(bulgarian[index].textContent).toMatch(/[а-я]/i)
    expect(bulgarian[index].className).toBe(badge.className)
  })
})
