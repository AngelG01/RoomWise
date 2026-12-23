import { useState } from 'react'
import { BedDouble, Brush, Check, CircleCheck, CircleMinus, RefreshCw, Sparkles, UserRound } from 'lucide-react'
import { writeWithCsrf } from './auth'
import Button from './components/Button'
import type { Language } from './language'
import useHotelRooms, { groupRooms, statuses, type Room, type RoomStatus } from './useHotelRooms'

const icons = { clean: CircleCheck, dirty: Brush, cleaning: Sparkles, out_of_service: CircleMinus }
const keys = Object.keys(statuses) as RoomStatus[]
const plural = { clean: 'Чисти', dirty: 'Мръсни', cleaning: 'Почистване', out_of_service: 'Извън експлоатация' }

type Props = {
  hotelId: string
  language: Language
  onSignedOut: () => void
  addRoomHref: string
}

export default function HousekeepingPage({ hotelId, language, onSignedOut, addRoomHref }: Props) {
  const bg = language === 'bg'
  const { rooms, setRooms, failed, refresh } = useHotelRooms(hotelId, onSignedOut)
  const [filter, setFilter] = useState<RoomStatus | null>(null)
  const [type, setType] = useState('')
  const [saving, setSaving] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const groups = groupRooms(rooms ?? [])
  const visible = (rooms ?? []).filter(room => (!type || String(room.room_type_id) === type)
    && (!filter || room.housekeeping_status === filter))

  function reload() {
    setNotice('')
    setError('')
    setType('')
    refresh()
  }

  async function changeStatus(room: Room, next: RoomStatus) {
    if (saving !== null || next === room.housekeeping_status) return
    setSaving(room.id)
    setNotice('')
    setError('')
    try {
      const response = await writeWithCsrf('hotels/' + hotelId + '/rooms/' + room.id, 'PATCH', {
        housekeeping_status: next,
      })
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (response.status === 400 && (await response.json()).errors?.housekeeping_status?.[0]?.code === 'occupied') {
        setError(bg ? 'Стаята е заета и не може да бъде спряна от експлоатация.'
          : 'This room is occupied and cannot be taken out of service.')
        refresh()
        return
      }
      if (!response.ok) throw new Error('Room update failed')
      const updated = await response.json()
      if (updated.id !== room.id || updated.housekeeping_status !== next) throw new Error('Update unconfirmed')
      setRooms(current => current?.map(item => item.id === room.id ? { ...item, housekeeping_status: next } : item) ?? null)
      setNotice((bg ? 'Стая ' : 'Room ') + room.number + ' · ' + statuses[next][language])
    } catch {
      setError(bg ? 'Промяната не е потвърдена. Обновете списъка.' : 'Status change unconfirmed. Refresh the room list.')
    } finally {
      setSaving(null)
    }
  }

  return <section className="space-y-5 py-5 sm:space-y-6 sm:py-[30px]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="hotel-page-title">{bg ? 'Почистване' : 'Housekeeping'}</h1>
      <Button variant="secondary" className="border-line! text-brand!" disabled={saving !== null || (!rooms && !failed)} onClick={reload}>
        <RefreshCw size={16} strokeWidth={1.6} aria-hidden="true" />{bg ? 'Обнови' : 'Refresh'}
      </Button>
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {failed ? <p role="alert">{bg ? 'Стаите не се заредиха. Натиснете Обнови.' : 'Could not load rooms. Select Refresh to try again.'}</p>
      : !rooms ? <p role="status">{bg ? 'Зареждане…' : 'Loading rooms…'}</p>
      : !rooms.length ? <div className="space-y-4 rounded-panel border border-line bg-white py-14 text-center">
        <BedDouble className="mx-auto text-brand" size={32} />
        <p>{bg ? 'Все още няма стаи в този хотел.' : 'This hotel has no rooms yet.'}</p>
        <a href={addRoomHref} className="font-semibold text-brand hover:underline">{bg ? 'Добавяне на стая' : 'Add room'}</a>
      </div> : <>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {keys.map(key => {
            const Icon = icons[key]
            const label = bg ? plural[key] : statuses[key].en
            const count = rooms.filter(room => room.housekeeping_status === key).length
            return <button key={key} type="button" aria-pressed={filter === key}
              aria-label={label + ' ' + count}
              onClick={() => setFilter(filter === key ? null : key)}
              className="flex min-w-0 cursor-pointer flex-col justify-between gap-1 rounded-panel border border-line bg-surface p-3 text-left shadow-panel hover:border-brand focus-visible:outline-brand aria-pressed:border-brand aria-pressed:bg-highlight aria-pressed:ring-1 aria-pressed:ring-brand motion-safe:transition-colors sm:px-5 sm:py-4">
              <span className="flex w-full flex-col items-start gap-2 text-[13px] font-medium text-[#41585a] sm:flex-row-reverse sm:items-center sm:justify-between sm:text-sm">
                <span className={'grid size-8 shrink-0 place-items-center rounded-full ' + statuses[key].style}>
                  <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span className="wrap-anywhere">{label}</span>
              </span>
              <span className="text-2xl font-[550] tracking-tight tabular-nums sm:text-[31px] sm:leading-9">{count}</span>
            </button>
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-4">
          <select aria-label={bg ? 'Тип стая' : 'Room type'} value={type} onChange={event => setType(event.target.value)}
            className="min-h-11 max-w-full cursor-pointer rounded-control border border-line bg-white px-3 text-sm focus:outline-brand">
            <option value="">{bg ? 'Всички типове стаи' : 'All room types'}</option>
            {groups.map(([id, group]) => <option key={id} value={id}>{group[0].room_type_name}</option>)}
          </select>
          {(filter || type) && <Button variant="ghost" onClick={() => { setType(''); setFilter(null) }}>
            {bg ? 'Изчисти филтрите' : 'Clear filters'}
          </Button>}
          <span role="status" className="text-sm font-medium text-brand wrap-anywhere empty:hidden sm:ml-auto">{notice}</span>
        </div>
        {!visible.length && <p className="rounded-panel border border-line bg-white p-8 text-center text-muted">
          {bg ? 'Няма стаи с избраните филтри.' : 'No rooms match these filters.'}
        </p>}
        {groupRooms(visible).map(([id, group]) => <section key={id} className="space-y-3">
          <h2 className="type-section wrap-anywhere">{group[0].room_type_name} <span className="ml-1 rounded-full bg-highlight px-2.5 py-1 align-middle text-xs font-medium text-brand tabular-nums">{group.length}</span></h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4">
            {group.map(room => <RoomCard key={room.id} room={room} language={language} saving={saving}
              onChange={next => changeStatus(room, next)} />)}
          </div>
        </section>)}
      </>}
  </section>
}

function RoomCard({ room, language, saving, onChange }: {
  room: Room; language: Language; saving: number | null; onChange: (value: RoomStatus) => void
}) {
  const bg = language === 'bg'
  const status = room.housekeeping_status
  const label = (bg ? 'Стая ' : 'Room ') + room.number
  const Occupancy = room.occupied ? UserRound : BedDouble
  return <article aria-label={label} aria-busy={saving === room.id}
    className="flex min-w-0 flex-col gap-3 rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h3 className="text-base font-[550] wrap-anywhere">{label}</h3>
      <span className={'rounded-full px-3 py-1 text-xs font-medium ' + statuses[status].style}>{statuses[status][language]}</span>
    </div>
    <p className={'flex items-center gap-2 text-sm ' + (room.occupied ? 'font-medium text-brand' : 'text-muted')}>
      <Occupancy size={17} strokeWidth={1.6} aria-hidden="true" />{room.occupied ? (bg ? 'Заета' : 'Occupied') : (bg ? 'Незаета' : 'Vacant')}
    </p>
    <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-3">
      {(status === 'dirty' || status === 'cleaning') && <Button className="px-2!" disabled={saving !== null}
        onClick={() => onChange(status === 'dirty' ? 'cleaning' : 'clean')}>
        {status === 'dirty' ? <Brush size={16} /> : <Check size={16} />}
        {status === 'dirty' ? (bg ? 'Започни' : 'Start cleaning') : (bg ? 'Завърши' : 'Mark clean')}
      </Button>}
      <select aria-label={(bg ? 'Промени статуса · ' : 'Change status · ') + label} value=""
        disabled={saving !== null} onChange={event => onChange(event.target.value as RoomStatus)}
        className="min-h-11 min-w-0 flex-1 basis-36 cursor-pointer truncate rounded-control border border-line bg-white px-2 text-sm font-medium focus:outline-brand disabled:opacity-60">
        <option value="" disabled>{saving === room.id ? (bg ? 'Запазване…' : 'Saving…') : (bg ? 'Промени статус' : 'Change status')}</option>
        {keys.map(key => <option key={key} value={key} disabled={key === status || (room.occupied && key === 'out_of_service')}>
          {statuses[key][language]}
        </option>)}
      </select>
    </div>
  </article>
}
