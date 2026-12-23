import { useEffect, useRef, useState } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import { postWithCsrf } from './auth'
import Button from './components/Button'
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
type Choice = { id: number; number: string; capacity: number; dirty: boolean; over_capacity: boolean }

export default function TransferRoom(props: Props) {
  const [open, setOpen] = useState(false)
  const rooms = props.booking.rooms.filter(room => room.status === 'checked_in')
  if (!rooms.length) return null
  return <>
    <Button variant="secondary" onClick={() => setOpen(true)}>
      <ArrowRightLeft size={17} />{props.language === 'bg' ? 'Премести в друга стая' : 'Transfer room'}
    </Button>
    {open && <TransferDialog {...props} rooms={rooms} close={() => setOpen(false)} />}
  </>
}

function TransferDialog({ booking, rooms, hotelId, language, onSignedOut, onRefresh, close }:
  Props & { rooms: Booking['rooms']; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [source, setSource] = useState(rooms[0])
  const [choices, setChoices] = useState<Choice[] | null>(null)
  const [target, setTarget] = useState<Choice>()
  const [dirty, setDirty] = useState(false)
  const [capacity, setCapacity] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const bg = language === 'bg'
  const path = 'hotels/' + hotelId + '/reservations/' + booking.id + '/transfer'
  const version = booking.version
  const assignment = source.assignment_id
  const ready = target && (!target.dirty || dirty) && (!target.over_capacity || capacity)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const response = await postWithCsrf(path, { version, assignment_id: assignment })
        if (!active) return
        if ([401, 403].includes(response.status)) return onSignedOut()
        const data = await response.json()
        if (!active) return
        if (response.ok) setChoices(data.rooms)
        else setError(data.code || 'reload')
      } catch {
        if (active) setError('reload')
      }
    }
    load()
    return () => { active = false }
  }, [path, assignment, version, onSignedOut])

  function choose(room?: Choice) {
    setTarget(room)
    setDirty(false)
    setCapacity(false)
  }

  function dismiss() {
    close()
    if (error && error !== 'no_nights') onRefresh(false)
  }

  async function confirm() {
    if (!target || !ready || busy) return
    setBusy(true)
    try {
      const response = await postWithCsrf(path, {
        version, assignment_id: assignment, room_id: target.id,
        dirty_override: dirty, capacity_override: capacity,
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (response.status === 204) {
        close()
        return onRefresh(true)
      }
      setError(response.status === 409 ? 'changed' : 'reload')
    } catch {
      setError('reload')
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="transfer-title"
    onCancel={event => { event.preventDefault(); if (!busy) dismiss() }}
    className="m-auto w-[calc(100%-2rem)] max-w-lg space-y-4 rounded-panel bg-white p-5 text-sm text-ink shadow-xl backdrop:bg-slate-950/45 sm:p-6">
    <h2 id="transfer-title" className="type-section">{bg ? 'Преместване' : 'Transfer room'} · #{booking.id}</h2>
    <p className="font-semibold wrap-anywhere">{booking.first_name} {booking.last_name}</p>
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      {rooms.length > 1 && <Select label={bg ? 'От стая' : 'From room'} value={String(assignment)}
        options={rooms.map(room => ({ value: String(room.assignment_id), label: room.number }))}
        onChange={event => {
          setSource(rooms.find(room => room.assignment_id === Number(event.target.value))!)
          setChoices(null)
          setError('')
          choose()
        }} />}
      <p className="wrap-anywhere">{bg ? 'Стая' : 'Room'} {source.number} · {bg ? 'До' : 'Until'} {source.departure}</p>
      {error ? <p role="alert" className="text-red-700">{error === 'no_nights'
        ? (bg ? 'Няма оставащи нощувки. Първо удължете престоя.' : 'No nights remain. Extend the stay first.')
        : error === 'changed' ? (bg ? 'Данните се промениха. Презаредете резервацията.' : 'Details changed. Reload the reservation.')
        : (bg ? 'Презаредете и проверете резервацията.' : 'Reload and check the reservation before trying again.')}</p>
      : !choices ? <p role="status">{bg ? 'Проверка за свободни стаи…' : 'Checking available rooms…'}</p>
      : !choices.length ? <p role="status">{bg ? 'Няма свободна стая за целия оставащ престой.' : 'No other room is available for the entire remaining stay.'}</p>
      : <>
        <Select label={bg ? 'В стая' : 'To room'} placeholder={bg ? 'Изберете стая' : 'Choose a room'}
          value={target ? String(target.id) : ''}
          options={choices.map(room => ({
            value: String(room.id),
            label: room.number + (bg ? ' · Капацитет ' : ' · Capacity ') + room.capacity +
              (room.dirty ? (bg ? ' · Мръсна' : ' · Dirty') : ''),
          }))}
          onChange={event => choose(choices.find(room => room.id === Number(event.target.value)))} />
        {target && <div className="space-y-2 rounded-control bg-highlight p-4 wrap-anywhere">
          <p className="font-semibold">{source.number} → {target.number}</p>
          <p>{bg ? 'Предишната стая ще бъде отбелязана като мръсна. Цената и плащанията се запазват.'
            : 'The previous room will be marked dirty. The total and payments stay the same.'}</p>
        </div>}
        {target?.dirty && <label className="flex items-start gap-2 text-amber-900">
          <input type="checkbox" checked={dirty} onChange={event => setDirty(event.target.checked)} />
          {bg ? 'Разрешавам преместване в непочистена стая.' : 'Allow transfer to a dirty room.'}
        </label>}
        {target?.over_capacity && <label className="flex items-start gap-2 text-amber-900">
          <input type="checkbox" checked={capacity} onChange={event => setCapacity(event.target.checked)} />
          {bg ? 'Разрешавам надвишаване на капацитета.' : 'Allow the booking to exceed room capacity.'}
        </label>}
      </>}
    </fieldset>
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" disabled={busy} onClick={dismiss}>{error && error !== 'no_nights'
        ? (bg ? 'Презареди' : 'Reload') : (bg ? 'Отказ' : 'Cancel')}</Button>
      {!error && <Button disabled={!ready} loading={busy} onClick={confirm}>
        {bg ? 'Потвърди преместването' : 'Confirm transfer'}
      </Button>}
    </div>
  </dialog>
}
