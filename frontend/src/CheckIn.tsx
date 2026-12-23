import { useEffect, useRef, useState } from 'react'
import { LogIn } from 'lucide-react'
import { postWithCsrf } from './auth'
import Button from './components/Button'
import type { Language } from './language'
import type { Booking } from './ReservationList'

const reasons = {
  early: ['Arrival is in the future', 'Пристигането предстои'],
  ended: ['Departure date reached', 'Датата на заминаване е достигната'],
  cleaning: ['Cleaning in progress', 'Почиства се'],
  out_of_service: ['Out of service', 'Извън употреба'],
  occupied: ['Previous guest still checked in', 'Предишният гост още не е напуснал'],
}

export type Readiness = keyof typeof reasons | 'clean' | 'dirty' | null

type Props = {
  hotelId: string
  booking: Booking
  language: Language
  onSignedOut: () => void
  onRefresh: (success: boolean) => void
}

export default function CheckIn({ hotelId, booking, language, onSignedOut, onRefresh }: Props) {
  const bg = language === 'bg'
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [open])
  const [choice, setChoice] = useState('all')
  const [override, setOverride] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const eligible = booking.rooms.filter(r => r.check_in === 'clean' || r.check_in === 'dirty')
  const selected = eligible.filter(r => choice === 'all' || String(r.assignment_id) === choice)
  const dirty = selected.filter(r => r.check_in === 'dirty')
  const blocked = booking.rooms.filter(r => r.check_in && r.check_in in reasons)
  if (!eligible.length && !blocked.length) return null

  async function submit() {
    if (busy || !selected.length || (dirty.length && !override)) return
    setBusy(true)
    try {
      const response = await postWithCsrf('hotels/' + hotelId + '/reservations/' + booking.id + '/check-in', {
        version: booking.version,
        assignment_ids: selected.map(r => r.assignment_id),
        dirty_overrides: dirty.map(r => r.assignment_id),
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (response.status !== 204) throw new Error('Unconfirmed')
      dialog.current?.close()
      onRefresh(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return <div className="space-y-2 text-sm">
    {blocked.map(room => <p key={room.assignment_id} className="text-muted wrap-anywhere">
      {bg ? 'Стая' : 'Room'} {room.number} · {reasons[room.check_in as keyof typeof reasons][bg ? 1 : 0]}
    </p>)}
    {eligible.length > 0 && <>
      <Button onClick={() => {
        setOverride(false)
        setChoice('all')
        setOpen(true)
      }}><LogIn size={17} />{bg ? 'Настаняване' : 'Check in'}</Button>
      {open && <dialog ref={dialog} aria-label={bg ? 'Настаняване' : 'Check in'}
        onCancel={event => { event.preventDefault(); if (!busy) setOpen(false) }}
        className="m-auto w-[calc(100%-2rem)] max-w-md space-y-4 rounded-panel bg-white p-6 text-ink shadow-xl backdrop:bg-slate-950/45">
        <h2 className="type-section">{bg ? 'Настаняване' : 'Check in'} · #{booking.id}</h2>
        <p className="font-semibold wrap-anywhere">{booking.first_name} {booking.last_name}</p>
        <fieldset disabled={busy || error} className="divide-y divide-line rounded-lg border border-line">
          {eligible.length > 1 && <label className="flex items-center gap-3 p-3 font-semibold">
            <input type="radio" name={'arrival-' + booking.id} checked={choice === 'all'} onChange={() => { setChoice('all'); setOverride(false) }} />
            {bg ? 'Всички готови за настаняване' : 'All eligible rooms'} ({eligible.length})
          </label>}
          {eligible.map(room => <label key={room.assignment_id} className="flex items-center gap-3 p-3 wrap-anywhere">
            {eligible.length > 1 && <input type="radio" name={'arrival-' + booking.id} checked={choice === String(room.assignment_id)}
              onChange={() => { setChoice(String(room.assignment_id)); setOverride(false) }} />}
            {bg ? 'Стая' : 'Room'} {room.number}
            <span className={room.check_in === 'dirty' ? 'ml-auto text-amber-900' : 'ml-auto text-brand'}>
              {room.check_in === 'dirty' ? (bg ? 'Мръсна' : 'Dirty') : (bg ? 'Чиста' : 'Clean')}
            </span>
          </label>)}
        </fieldset>
        {dirty.length > 0 && <label className="flex items-start gap-3 rounded-lg bg-amber-50 p-3 text-amber-950 wrap-anywhere">
          <input type="checkbox" className="mt-1" checked={override} disabled={busy || error}
            onChange={event => setOverride(event.target.checked)} />
          {bg ? 'Разрешавам настаняване въпреки непочистените стаи' : 'I approve check-in despite the dirty room status'} · {dirty.map(r => r.number).join(', ')}
        </label>}
        {error ? <>
          <p role="alert" className="text-red-700">{bg ? 'Настаняването не е потвърдено. Обновете данните.' : 'Check-in unconfirmed. Refresh to check the latest room status.'}</p>
          <Button onClick={() => { dialog.current?.close(); onRefresh(false) }}>{bg ? 'Обнови' : 'Refresh'}</Button>
        </> : <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>{bg ? 'Отказ' : 'Cancel'}</Button>
          <Button loading={busy} disabled={dirty.length > 0 && !override} onClick={submit}>
            {bg ? 'Потвърди настаняването' : 'Confirm check-in'}
          </Button>
        </div>}
      </dialog>}
    </>}
  </div>
}
