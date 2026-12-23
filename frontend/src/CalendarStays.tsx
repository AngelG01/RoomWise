import { useEffect, useState } from 'react'
import { Plus, Users } from 'lucide-react'
import { apiBase } from './auth'
import type { Language } from './language'

const styles = {
  pending: { en: 'Pending', bg: 'Чакаща', dot: 'bg-[#b47a23]', bar: 'bg-[#fcf0d7] text-[#714711] border-[#b47a23]' },
  confirmed: { en: 'Confirmed', bg: 'Потвърдена', dot: 'bg-[#567ca8]', bar: 'bg-[#e3edf8] text-[#203e63] border-[#567ca8]' },
  checked_in: { en: 'Checked in', bg: 'Настанени', dot: 'bg-brand', bar: 'bg-[#cde9df] text-[#124b40] border-brand' },
  checked_out: { en: 'Checked out', bg: 'Напуснали', dot: 'bg-[#839297]', bar: 'bg-[#e9edef] text-[#42515a] border-[#839297]' },
}

type Stay = {
  id: number
  room_id: number
  reservation_id: number
  name: string
  headcount: number
  arrival: string
  departure: string
  status: keyof typeof styles
  deadline: string | null
}

type Result = { url: string; rooms: Map<number, Stay[]> | null }

function isVisible(stay: Stay, clock: number) {
  return !stay.deadline || Date.parse(stay.deadline) > clock
}

export function availableRoomsOn(
  date: string, rooms: { id: number; housekeeping_status: string }[], stays: Map<number, Stay[]>, clock: number,
) {
  let count = 0
  for (const room of rooms) {
    if (room.housekeeping_status === 'out_of_service') continue
    const occupied = stays.get(room.id)?.some(stay =>
      stay.status !== 'checked_out' && isVisible(stay, clock) && stay.arrival <= date && date < stay.departure
    )
    if (!occupied) count++
  }
  return count
}

export function useCalendarStays(hotelId: string, start: string, period: number, onSignedOut: () => void) {
  const url = apiBase + '/hotels/' + hotelId + '/calendar/?start=' + start + '&days=' + period
  const [result, setResult] = useState<Result | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(url, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if ([401, 403].includes(response.status)) return onSignedOut()
      if (!response.ok) throw new Error('Calendar unavailable')
      const { stays }: { stays: Stay[] } = await response.json()
      const rooms = new Map<number, Stay[]>()
      for (const stay of stays) {
        const group = rooms.get(stay.room_id)
        if (group) group.push(stay)
        else rooms.set(stay.room_id, [stay])
      }
      if (!controller.signal.aborted) setResult({ url, rooms })
    }
    load().catch(() => { if (!controller.signal.aborted) setResult({ url, rooms: null }) })
    return () => controller.abort()
  }, [url, onSignedOut, attempt])
  return {
    rooms: result?.url === url ? result.rooms : undefined,
    retry: () => { setResult(null); setAttempt(n => n + 1) },
    refresh: () => setAttempt(n => n + 1),
  }
}

export function CalendarLegend({ language }: { language: Language }) {
  return <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-slate-700">
    {Object.values(styles).map(style => <span key={style.en} className="flex items-center gap-1.5">
      <span className={'size-2.5 rounded-full ' + style.dot} />{style[language]}
    </span>)}
  </div>
}

type Props = {
  roomNumber: string
  onCreate: (arrival: string) => void
  onOpen: (id: number) => void
  columns: { iso: string; weekend: boolean }[]
  today: string
  offline: boolean
  stays: Stay[]
  language: Language
  clock: number
  heading: Intl.DateTimeFormat
}

export function CalendarStays({ columns, today, offline, stays, language, clock, heading, onOpen, roomNumber, onCreate }: Props) {
  const ends: number[] = []
  const visible = stays.filter(stay => isVisible(stay, clock))
  const template = 'repeat(' + columns.length + ', minmax(0, 1fr))'
  return <td colSpan={columns.length} className="relative border-b border-line p-0">
    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: template }}>
      {columns.map(({ iso, weekend }) => {
        const cell = 'border-r border-line ' +
          (offline ? 'bg-red-50' : iso === today ? 'bg-[#eef7f3]' : weekend ? 'bg-workspace' : '')
        if (offline || iso < today || iso >= '9999-12-31' ||
          visible.some(stay => stay.arrival <= iso && iso < stay.departure)) {
          return <div key={iso} className={cell} />
        }
        const label = (language === 'bg' ? 'Нова резервация · Стая ' : 'New reservation · Room ') +
          roomNumber + ' · ' + heading.format(new Date(iso))
        return <button type="button" key={iso} aria-label={label} title={label} aria-haspopup="dialog"
          onClick={() => onCreate(iso)}
          className={cell + ' group/cell grid cursor-pointer place-items-center text-brand hover:bg-highlight focus-visible:bg-highlight focus-visible:outline-2 focus-visible:-outline-offset-2'}>
          <Plus aria-hidden="true" size={18} className="opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100" />
        </button>
      })}
    </div>
    <div className="pointer-events-none relative grid gap-y-1 py-2" style={{ gridTemplateColumns: template }}>
      {visible.map(stay => {
        const first = columns.findIndex(day => day.iso >= stay.arrival)
        const end = columns.findIndex(day => day.iso >= stay.departure)
        const last = end === -1 ? columns.length : end
        if (first < 0 || last <= first) return null
        // Historical stays may share dates with a new booking after early checkout.
        const free = ends.findIndex(previous => previous <= first)
        const row = free === -1 ? ends.length : free
        ends[row] = last
        const style = styles[stay.status]
        const dates = heading.formatRange(new Date(stay.arrival), new Date(stay.departure))
        const label = [stay.name, style[language], dates, (language === 'bg' ? 'Гости ' : 'Guests ') + stay.headcount,
          '#' + stay.reservation_id].join(' · ')
        return <button key={stay.id} type="button" title={label} aria-label={label} aria-haspopup="dialog"
          onClick={() => onOpen(stay.reservation_id)}
          style={{ gridColumn: (first + 1) + ' / ' + (last + 1), gridRow: row + 1 }}
          className={'pointer-events-auto mx-0.5 flex h-10 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border-l-[3px] px-1.5 text-xs font-[550] motion-safe:transition-[filter] hover:brightness-95 focus:outline-brand ' +
            style.bar + (stay.arrival < columns[0].iso ? ' rounded-l-none' : '') +
            (stay.departure > columns[columns.length - 1].iso && Date.parse(stay.departure) > Date.parse(columns[columns.length - 1].iso) + 86400000 ? ' rounded-r-none' : '')}>
          <span className="truncate">{stay.name}</span>
          {last - first > 1 && <span className="ml-auto flex items-center gap-1 font-medium">
            <Users size={13} aria-hidden="true" />{stay.headcount}
          </span>}
        </button>
      })}
    </div>
  </td>
}
