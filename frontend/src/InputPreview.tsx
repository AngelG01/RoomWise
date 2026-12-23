import { useState, type FocusEvent } from 'react'
import Input from './components/Input'

export default function InputPreview() {
  const [errors, setErrors] = useState<Record<string, string>>({})

  function validate(input: HTMLInputElement) {
    const { name, validity } = input
    const error = validity.valid ? '' : {
      hotel: 'Enter a hotel name.',
      email: 'Enter a valid email address.',
      password: 'Use at least 8 characters.',
      occupancy: 'Enter a whole number of 1 or more.',
    }[name]
    setErrors(previous => ({ ...previous, [name]: error ?? '' }))
  }

  function validateOnBlur(event: FocusEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement) validate(event.target)
  }

  return (
    <section id="inputs" className="mb-6 scroll-mt-6 rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
      <h2 className="type-section">Input fields</h2>
      <p className="type-body mt-1 text-muted">
        Use sample data only. Leave a field to check its value. Nothing is submitted.
      </p>
      <div
        className="mt-6 grid gap-5 sm:grid-cols-2"
        onBlur={validateOnBlur}
        onChange={event => {
          const input = event.target
          if (input instanceof HTMLInputElement && errors[input.name]) validate(input)
        }}
      >
        <Input label="Hotel name" name="hotel" placeholder="Hotel Rila" required
          pattern=".*\S.*" error={errors.hotel} />
        <Input label="Email address" name="email" type="email" required
          placeholder="owner@example.com" error={errors.email} />
        <Input label="Sample password" name="password" type="password" required
          placeholder="Enter a sample password" autoComplete="new-password"
          minLength={8} hint="Use at least 8 characters." error={errors.password} />
        <Input label="Maximum occupancy" name="occupancy" type="number" required
          min={1} step={1} placeholder="2" hint="Number of guests per room." error={errors.occupancy} />
        <Input label="Currency" value="EUR" disabled />
      </div>
    </section>
  )
}
