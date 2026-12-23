import { useEffect, useRef, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { postWithCsrf } from './auth'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import type { Language } from './language'
import type { Booking } from './ReservationList'

type Props = {
  hotelId: string
  booking: Booking
  language: Language
  onSignedOut: () => void
  onRefresh: (success: boolean) => void
}
type Quote = { nights: number; rate: string; extra: string; total: string }
type Alternative = { number: string; max_occupancy: number }

export default function ExtendStay(props: Props) {
  const [open, setOpen] = useState(false)
  const rooms = props.booking.rooms.filter(room => room.status === 'checked_in')
  if (!rooms.length) return null
  return <>
    <Button variant="secondary" onClick={() => setOpen(true)}>
      <CalendarPlus size={17} />{props.language === 'bg' ? 'Удължи престоя' : 'Extend stay'}
    </Button>
    {open && <ExtensionDialog {...props} rooms={rooms} close={() => setOpen(false)} />}
  </>
}

function ExtensionDialog({ booking, hotelId, rooms, language, onSignedOut, onRefresh, close }:
  Props & { rooms: Booking['rooms']; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState(rooms[0].assignment_id)
  const [departure, setDeparture] = useState('')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [alternatives, setAlternatives] = useState<Alternative[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const bg = language === 'bg'
  const room = rooms.find(item => item.assignment_id === target)!
  const earliest = new Date(room.departure)
  earliest.setUTCDate(earliest.getUTCDate() + 1)
  const money = new Intl.NumberFormat(bg ? 'bg-BG' : 'en-IE', { style: 'currency', currency: booking.currency })
  const reload = error === 'reload'

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  function reset() {
    setQuote(null)
    setError('')
    setAlternatives(null)
  }

  async function submit() {
    setBusy(true)
    reset()
    try {
      const response = await postWithCsrf('hotels/' + hotelId + '/reservations/' + booking.id + '/extend', {
        version: booking.version, assignment_id: target, departure, currency: booking.currency,
        ...(quote && { confirm_extra: quote.extra }),
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (response.status === 204) {
        close()
        return onRefresh(true)
      }
      const data = await response.json()
      if (response.ok) setQuote(data)
      else if (data.code === 'unavailable') setAlternatives(data.alternatives)
      else if (data.code === 'price_changed') setError('price')
      else setError(response.status === 400 ? 'date' : 'reload')
    } catch {
      setError('reload')
    } finally {
      setBusy(false)
    }
  }

  function dismiss() {
    close()
    if (reload) onRefresh(false)
  }

  return <dialog ref={dialog} aria-labelledby="extend-title"
    onCancel={event => { event.preventDefault(); if (!busy) dismiss() }}
    className="m-auto w-[calc(100%-2rem)] max-w-lg space-y-4 rounded-panel bg-white p-5 text-sm text-ink shadow-xl backdrop:bg-slate-950/45 sm:p-6">
    <h2 id="extend-title" className="type-section">{bg ? 'Удължи престоя' : 'Extend stay'} · #{booking.id}</h2>
    <p className="font-semibold wrap-anywhere">{booking.first_name} {booking.last_name}</p>
    <fieldset disabled={busy || reload} className="min-w-0 space-y-3">
      {rooms.length > 1 && <Select label={bg ? 'Стая' : 'Room'} value={String(target)}
        options={rooms.map(item => ({ value: String(item.assignment_id), label: item.number }))}
        onChange={event => { setTarget(Number(event.target.value)); setDeparture(''); reset() }} />}
      <p className="wrap-anywhere">{bg ? 'Стая' : 'Room'} {room.number} · {bg ? 'Заминаване' : 'Current checkout'} {room.departure}</p>
      <Input type="date" label={bg ? 'Нова дата на заминаване' : 'New checkout date'}
        min={earliest.toISOString().slice(0, 10)} value={departure}
        onChange={event => { setDeparture(event.target.value); reset() }} />
    </fieldset>
    {quote && <div role="status" className="space-y-2 rounded-control bg-highlight p-4">
      <p>{bg ? 'Допълнителни нощувки' : 'Extra nights'} · {quote.nights} × {money.format(Number(quote.rate))} = {money.format(Number(quote.extra))}</p>
      <p className="font-semibold">{bg ? 'Обща сума за резервацията' : 'Reservation total'} · {money.format(Number(booking.total))} → {money.format(Number(quote.total))}</p>
    </div>}
    {alternatives && <div role="alert" className="rounded-control bg-amber-50 p-4 text-amber-950">
      <p>{bg ? 'Стаята не е свободна за тези нощувки.' : 'This room is unavailable for the extra nights.'}</p>
      {alternatives.length > 0 ? <>
        <p className="mt-2 font-semibold">{bg ? 'Свободни стаи и капацитет' : 'Available rooms and capacity'}</p>
        <ul className="max-h-36 overflow-y-auto">{alternatives.map(item =>
          <li key={item.number} className="wrap-anywhere">{item.number} · {item.max_occupancy}</li>)}</ul>
      </> : <p>{bg ? 'Няма други свободни стаи.' : 'No other rooms are available.'}</p>}
    </div>}
    {error && <p role="alert" className="text-red-700">{reload
      ? (bg ? 'Проверете резервацията след презареждане.' : 'Reload and check the reservation before trying again.')
      : error === 'price' ? (bg ? 'Цената се промени. Проверете отново.' : 'The rate changed. Check again.')
      : (bg ? 'Изберете друга бъдеща дата.' : 'Choose a different future checkout date.')}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" disabled={busy} onClick={dismiss}>{reload
        ? (bg ? 'Презареди' : 'Reload') : (bg ? 'Отказ' : 'Cancel')}</Button>
      {!reload && <Button loading={busy} disabled={departure <= room.departure} onClick={submit}>
        {quote ? (bg ? 'Потвърди удължаването' : 'Confirm extension') : (bg ? 'Провери наличност' : 'Check availability')}
      </Button>}
    </div>
  </dialog>
}
