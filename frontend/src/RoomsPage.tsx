import { useEffect, useRef, useState } from 'react'
import { BedDouble, Layers, Pencil, Plus, Users } from 'lucide-react'
import type { RoomDetails } from './AddRoomForm'
import RoomTypesPage from './RoomTypesPage'
import { apiBase } from './auth'
import Button from './components/Button'
import type { Language } from './language'

import { statuses } from './useHotelRooms'

type Room = RoomDetails & {
  room_type_name: string
  nightly_rate: string
}
type Page = { count: number; next: string | null; currency: string; results: Room[] }
type Props = { hotelId: string; language: Language; onSignedOut: () => void; hrefFor?: (id: string) => string }

export default function RoomsPage({ hotelId, language, onSignedOut, hrefFor }: Props) {
  const bg = language === 'bg'
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Page | null>(null)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const [editing, setEditing] = useState<Room | null>(null)
  const [saved, setSaved] = useState('')

  function closeEditor() {
    dialog.current?.close()
    setEditing(null)
  }

  function refreshAfterSave(number: string) {
    closeEditor()
    setSaved(number)
    setData(null)
    setRevision(value => value + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(`${apiBase}/hotels/${hotelId}/rooms/?page=${page}`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if (response.status === 401 || response.status === 403) return onSignedOut()
      if (!response.ok) throw new Error('Room list unavailable')
      const result: Page = await response.json()
      if (!Array.isArray(result.results) || !/^[A-Z]{3}$/.test(result.currency)
        || result.results.some(room => !Object.hasOwn(statuses, room.housekeeping_status))) {
        throw new Error('Invalid room list')
      }
      if (!controller.signal.aborted) setData(result)
    }
    load().catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [hotelId, page, revision, onSignedOut])

  function goTo(next: number) {
    setSaved('')
    setData(null)
    setPage(next)
    document.documentElement.scrollTop = 0
  }

  const labels = bg ? ['Стая', 'Тип стая', 'Капацитет', 'Цена на нощ', 'Почистване']
    : ['Room', 'Room type', 'Capacity', 'Nightly rate', 'Housekeeping']
  const money = new Intl.NumberFormat(bg ? 'bg-BG' : 'en-IE', { style: 'currency', currency: data?.currency ?? 'EUR' })
  return (
    <section aria-labelledby="rooms-title" className="py-5 sm:py-[30px]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 sm:mb-7">
        <h1 id="rooms-title" className="hotel-page-title flex items-center gap-3">
          {bg ? 'Стаи' : 'Rooms'}
          {data && <span className="rounded-full bg-highlight px-3 py-1 font-sans text-sm font-medium tracking-normal text-brand tabular-nums">{data.count}</span>}
        </h1>
        {hrefFor && <div role="group" aria-label={bg ? 'Управление на стаите' : 'Room management'}
          className="grid w-full grid-cols-2 gap-2 text-sm font-[550] sm:flex sm:w-auto">
          <a href={hrefFor('room-types')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-line bg-surface px-2 text-center hover:bg-highlight sm:px-4">
            <Layers size={17} strokeWidth={1.6} aria-hidden="true" />{bg ? 'Типове стаи' : 'Room types'}
          </a>
          <a href={hrefFor('add-room')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-brand px-2 text-center text-white hover:bg-teal-900 sm:px-4">
            <Plus size={18} aria-hidden="true" />{bg ? 'Добавяне на стая' : 'Add room'}
          </a>
        </div>}
      </div>
      {saved && <p role="status" className="mb-4 break-words rounded-control bg-teal-50 p-3 text-sm font-medium text-teal-900">
        {bg ? 'Стаята е обновена' : 'Room updated'} · {saved}
      </p>}
      <dialog ref={dialog} aria-label={bg ? 'Редактиране на стая' : 'Edit room'}
        onCancel={event => {
          event.preventDefault()
          if (!event.currentTarget.querySelector('fieldset:disabled')) closeEditor()
        }}
        className="m-auto max-h-[92dvh] w-[94vw] max-w-2xl overflow-y-auto rounded-panel bg-workspace p-4 text-ink shadow-overlay backdrop:bg-slate-950/40 sm:p-6">
        {editing && <RoomTypesPage hotelId={hotelId} language={language} onSignedOut={onSignedOut}
          edit={{ room: editing, cancel: closeEditor, saved: refreshAfterSave }} />}
      </dialog>
      {failed ? <div role="alert" className="grid justify-items-start gap-3">
        <p>{bg ? 'Стаите не се заредиха.' : 'Could not load rooms.'}</p>
        <Button onClick={() => { setFailed(false); setRevision(value => value + 1) }}>
          {bg ? 'Опитайте отново' : 'Try again'}
        </Button>
      </div> : !data ? <p role="status">{bg ? 'Зареждане…' : 'Loading rooms…'}</p>
        : !data.count ? <div className="grid justify-items-center gap-3 rounded-panel border border-line bg-surface px-5 py-12 text-center">
          <BedDouble className="text-brand" size={32} aria-hidden="true" />
          <h2 className="type-section">{bg ? 'Все още няма стаи' : 'No rooms yet'}</h2>
          <p className="text-slate-600">{bg ? 'Изберете „Добавяне на стая“, за да създадете първата стая.' : 'Select Add room to create your first room.'}</p>
        </div> : <>
          <div className="@container">
            <table className="block w-full text-left text-sm @3xl:table @3xl:border-separate @3xl:border-spacing-0 @3xl:overflow-hidden @3xl:rounded-panel @3xl:border @3xl:border-line @3xl:bg-surface @3xl:shadow-panel">
              <thead className="sr-only bg-[#eef2ee] text-[13px] text-brand @3xl:not-sr-only @3xl:table-header-group">
                <tr>{labels.map(label => <th scope="col" key={label} className="px-4 py-3 font-medium">{label}</th>)}
                  <th scope="col"><span className="sr-only">{bg ? 'Действия' : 'Actions'}</span></th>
                </tr>
              </thead>
              <tbody className="grid gap-4 @3xl:table-row-group">
                {data.results.map(room => {
                  const status = statuses[room.housekeeping_status]
                  const custom = room.nightly_rate_override != null
                  const values = [room.room_type_name,
                    <span className="inline-flex items-center gap-2 tabular-nums">
                      <Users size={16} strokeWidth={1.6} className="text-muted" aria-hidden="true" />{room.max_occupancy}
                    </span>,
                    <span className="grid gap-0.5">
                      <span className="text-[15px] font-[550] tabular-nums">{money.format(Number(room.nightly_rate))}</span>
                      <span className={custom ? 'text-xs font-medium text-brand' : 'text-xs text-slate-600'}>
                        {custom ? (bg ? 'Индивидуална цена' : 'Custom rate') : (bg ? 'Цена за типа стая' : 'Room type rate')}
                      </span>
                    </span>,
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${status.style}`}>{status[language]}</span>]
                  return <tr key={room.id} className="grid gap-3 rounded-panel border border-line bg-surface p-4 shadow-panel @3xl:table-row @3xl:border-0 @3xl:shadow-none @3xl:hover:bg-workspace @3xl:*:border-t @3xl:*:border-line">
                    <th scope="row" className="border-b border-line pb-3 text-[15px] font-[550] wrap-anywhere @3xl:border-b-0 @3xl:px-4 @3xl:py-4">
                      <span className="flex items-center gap-3">
                        <BedDouble size={32} strokeWidth={1.6} className="shrink-0 rounded-full bg-highlight p-1.5 text-brand" aria-hidden="true" />
                        {room.number}
                      </span>
                    </th>
                    {values.map((value, i) => (
                      <td key={labels[i + 1]} className="flex items-center justify-between gap-3 text-right wrap-anywhere @3xl:table-cell @3xl:px-4 @3xl:py-4 @3xl:text-left">
                        <span aria-hidden="true" className="shrink-0 text-muted @3xl:hidden">{labels[i + 1]}</span>
                        {value}
                      </td>
                    ))}
                    <td className="block text-right @3xl:table-cell @3xl:pr-3">
                      <Button variant="ghost" aria-label={`${bg ? 'Редактиране' : 'Edit'} ${room.number}`}
                        onClick={() => {
                          setSaved('')
                          setEditing(room)
                          dialog.current?.showModal()
                        }}>
                        <Pencil size={16} aria-hidden="true" />{bg ? 'Редактиране' : 'Edit'}
                      </Button>
                    </td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
          {(page > 1 || data.next) && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" disabled={page === 1} onClick={() => goTo(page - 1)}>{bg ? 'Назад' : 'Previous'}</Button>
            <span className="text-sm">{bg ? 'Страница' : 'Page'} {page}</span>
            <Button variant="secondary" disabled={!data.next} onClick={() => goTo(page + 1)}>{bg ? 'Напред' : 'Next'}</Button>
          </div>}
        </>}
    </section>
  )
}
