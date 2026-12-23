import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Button from './Button'

afterEach(cleanup)

it('defaults to a non-submitting button and supports explicit submit', () => {
  const { rerender } = render(<Button>Save</Button>)
  expect(screen.getByRole('button').getAttribute('type')).toBe('button')
  rerender(<Button type="submit">Save</Button>)
  expect(screen.getByRole('button').getAttribute('type')).toBe('submit')
})

it.each(['primary', 'secondary', 'danger', 'ghost'] as const)(
  'blocks disabled and loading clicks and restores the %s action',
  variant => {
    const onClick = vi.fn()
    const props = { variant, onClick }
    const { rerender } = render(<Button {...props} disabled>Save</Button>)
    fireEvent.click(screen.getByRole('button'))
    rerender(<Button {...props} loading>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
    rerender(<Button {...props}>Save</Button>)
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  },
)
