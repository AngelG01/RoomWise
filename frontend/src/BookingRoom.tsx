import { useEffect, useState } from 'react'
import { apiBase } from './auth'
import Button from './components/Button'
import Input from './components/Input'
import Select from './components/Select'
import type { Language } from './language'
type Room = { id: number; number: string; max_occupancy: number }
export type Stay = {
  key: number
  arrival: string
  departure: string
  room?: Room
  preferredId?: number
  rate: string
}

export function validRate(value: string) {
  return !value || /^\d{1,8}(\.\d{1,2})?$/.test(value.trim().replace(',', '.'))
}

type Props = {
  editing?: number
  today: string
  originalArrival?: string
  index: number
  stays: Stay[]
  path: string
  language: Language
  onSignedOut: () => void
  onChange: (stay: Stay) => void
  onRemove: () => void
}

export default function BookingRoom({ today, editing, originalArrival, index, stays, path, language, onSignedOut, onChange, onRemove }: Props) {
  const bg = language === 'bg'
  const stay = stays[index]
  const { arrival, departure, room } = stay
  const [availability, setAvailability] = useState<{ arrival: string; departure: string; rooms: Room[] } | null>(null)
  const rooms = availability?.arrival === arrival && availability.departure === departure ? availability.rooms : null
  const [revision, setRevision] = useState(0)
  const [roomsFailed, setRoomsFailed] = useState(false)
  const past = !!arrival && arrival < today && arrival !== originalArrival
  const earliest = arrival.length === 10 && arrival >= today ? arrival : today
  const nextDay = new Date(earliest + 'T00:00:00Z')
  nextDay.setUTCDate(nextDay.getUTCDate() + 1)
  const validDates = !past && arrival.length === 10 && departure.length === 10 && departure > arrival
  const choices = (rooms ?? []).filter(item => !stays.some(other =>
    other.key !== stay.key && other.room?.id === item.id && other.arrival < departure && other.departure > arrival
  ))

  useEffect(() => {
    setAvailability(null)
    setRoomsFailed(false)
    if (!validDates) return
    const controller = new AbortController()
    async function load() {
      const params = new URLSearchParams({ arrival, departure })
      if (editing) params.set('editing', String(editing))
      const response = await fetch(`${apiBase}/${path}/availability/?${params}`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (!response.ok) throw new Error('Availability unavailable')
      const result = await response.json()
      if (!controller.signal.aborted) setAvailability({ arrival, departure, rooms: result.rooms })
    }
    load().catch(() => { if (!controller.signal.aborted) setRoomsFailed(true) })
    return () => controller.abort()
  }, [editing, arrival, departure, validDates, revision, path, onSignedOut])

  const preferred = choices.find(item => item.id === stay.preferredId)
  useEffect(() => {
    if (!room && preferred) onChange({ ...stay, room: preferred })
  }, [room, preferred, stay, onChange])

  return (
    <fieldset className={'grid min-w-0 gap-4 sm:col-span-2 sm:grid-cols-2 ' +
      (stays.length > 1 ? 'rounded-panel border border-line bg-workspace p-3 sm:p-4' : '')}>
      <legend className="sr-only">{bg ? 'Стая' : 'Room'} {index + 1}</legend>
      {stays.length > 1 && <div className="flex items-center justify-between sm:col-span-2">
        <h3 className="font-[550] text-brand">{bg ? 'Стая' : 'Room'} {index + 1}</h3>
        {!editing && <button type="button" className="cursor-pointer py-2 text-sm font-medium text-red-700 hover:underline"
          onClick={onRemove}>{bg ? 'Премахване' : 'Remove room'}</button>}
      </div>}
      <Input type="date" required label={bg ? 'Пристигане' : 'Arrival'} value={arrival} min={originalArrival && originalArrival < today ? originalArrival : today}
        error={past ? (bg ? 'Не може да изберете минала дата.' : 'Arrival cannot be in the past.') : undefined}
        onChange={event => onChange({ ...stay, arrival: event.target.value, room: undefined })} />
      <Input type="date" required label={bg ? 'Заминаване' : 'Departure'} value={departure}
        min={originalArrival && originalArrival < today ? undefined : nextDay.toISOString().slice(0, 10)}
        error={arrival && departure && departure <= arrival ? (bg ? 'Изберете по-късна дата.' : 'Choose a date after arrival.') : undefined}
        onChange={event => onChange({ ...stay, departure: event.target.value, room: undefined })} />
      <div className="min-w-0">
        <Select required label={bg ? 'Свободна стая' : 'Available room'} value={room ? String(room.id) : ''}
          placeholder={bg ? 'Изберете стая' : 'Select a room'} disabled={!choices.length}
          options={choices.map(item => ({ value: String(item.id), label: item.number + (bg ? ' · Капацитет ' : ' · Sleeps ') + item.max_occupancy }))}
          onChange={event => onChange({ ...stay, preferredId: undefined, room: choices.find(item => String(item.id) === event.target.value) })} />
        {rooms && stay.preferredId && !preferred && !room && <p role="alert" className="mt-2 text-sm text-red-700">
          {bg ? 'Избраната стая не е свободна за тези дати.' : 'The selected room is unavailable for these dates.'}
        </p>}
        {validDates && !rooms && !roomsFailed && <p role="status">{bg ? 'Проверка…' : 'Checking availability…'}</p>}
        {roomsFailed && <Button variant="ghost" onClick={() => setRevision(n => n + 1)}>{bg ? 'Нова проверка' : 'Retry availability check'}</Button>}
        {rooms && !choices.length && <p role="status" className="mt-2 text-sm">{bg ? 'Няма свободни стаи за тези дати.' : 'No rooms available for these dates.'}</p>}
      </div>
      <Input label={bg ? 'Цена на нощ (по избор)' : 'Nightly rate (optional)'} inputMode="decimal"
        placeholder={bg ? 'Цена на стаята' : 'Room rate'} value={stay.rate}
        onChange={event => onChange({ ...stay, rate: event.target.value })}
        error={!validRate(stay.rate) ? (bg ? 'Невалидна сума.' : 'Enter a valid amount.') : undefined} />
    </fieldset>
  )
}
