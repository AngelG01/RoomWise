import { useState } from 'react'
import Select from './components/Select'

const roomTypes = [
  { value: 'single', label: 'Single room' },
  { value: 'double', label: 'Double room' },
  { value: 'family', label: 'Family room' },
  { value: 'suite', label: 'Suite (unavailable)', disabled: true },
]

export default function SelectPreview() {
  const [room, setRoom] = useState('')
  const [touched, setTouched] = useState(false)

  return (
    <section id="selects" className="mb-6 scroll-mt-6 rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
      <h2 className="type-section">Dropdowns</h2>
      <p className="type-body mt-1 text-muted">Try a selection or leave the required field empty. Changes stay in this preview.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Select label="Room type" required placeholder="Select a room type" options={roomTypes}
          value={room} onChange={event => setRoom(event.target.value)} onBlur={() => setTouched(true)}
          error={touched && !room ? 'Choose a room type.' : undefined} />
        <Select label="Reservation status" defaultValue="confirmed" options={[
          { value: 'pending', label: 'Pending' },
          { value: 'confirmed', label: 'Confirmed' },
          { value: 'checked_in', label: 'Checked-in' },
          { value: 'checked_out', label: 'Checked-out' },
          { value: 'cancelled', label: 'Cancelled' },
        ]} />
        <Select label="Payment method" placeholder="Select a payment method" options={[
          { value: 'cash', label: 'Cash' },
          { value: 'card', label: 'Credit or debit card' },
          { value: 'transfer', label: 'Bank transfer' },
          { value: 'online', label: 'Online payment' },
          { value: 'other', label: 'Other' },
        ]} />
        <Select label="Hotel" disabled options={[{ value: '41', label: 'Hotel Rila' }]}
          hint="Disabled example" />
      </div>
    </section>
  )
}
