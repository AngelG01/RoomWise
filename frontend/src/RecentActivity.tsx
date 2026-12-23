import { ArrowRightLeft, CalendarCheck, History, LogIn, LogOut, Wallet } from 'lucide-react'
import type { Language } from './language'
import type { StayEvent } from './useDashboard'

const examples = import.meta.env.DEV ? [
  { time: '14:35', room: '204', icon: LogIn, en: 'Guest checked in', bg: 'Настанен гост' },
  { time: '13:10', room: '102', icon: Wallet, en: 'Payment received', bg: 'Получено плащане' },
  { time: '11:45', room: '301', icon: CalendarCheck, en: 'Reservation confirmed', bg: 'Потвърдена резервация' },
  { time: '10:20', room: '105', icon: LogOut, en: 'Guest checked out', bg: 'Гостът напусна' },
] : []

type Props = {
  language: Language
  sample: boolean
  events?: StayEvent[]
  timeZone?: string
  loading: boolean
  failed: boolean
}

export default function RecentActivity({ language, sample, events, timeZone, loading, failed }: Props) {
  const bg = language === 'bg'
  const format = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', {
    timeZone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
  const rows = sample ? examples.map(item => ({
    ...item, at: '2026-12-14T' + item.time, key: item.time, name: '',
  })) : (events ?? []).map(item => {
    const arrival = item.event === 'checked_in_at'
    return {
      ...item, key: item.event + item.id, time: format.format(new Date(item.at)),
      icon: item.event === 'transfer' ? ArrowRightLeft : arrival ? LogIn : LogOut,
      en: item.event === 'transfer' ? 'Room transferred' : arrival ? 'Guest checked in' : 'Guest checked out',
      bg: item.event === 'transfer' ? 'Преместване' : arrival ? 'Настанен гост' : 'Гостът напусна',
    }
  })
  return (
    <section aria-labelledby="activity-title" className="mt-6 rounded-panel border border-line bg-surface shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <h2 id="activity-title" className="type-section">{bg ? 'Последни действия' : 'Recent activity'}</h2>
        {sample && <span className="type-caption rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-950">
          {bg ? 'Примерни данни · 14 дек. 2026' : 'Sample data · 14 Dec 2026'}
        </span>}
      </div>
      {rows.length ? (
        <ol className="divide-y divide-line px-4 sm:px-5">
          {rows.map(({ key, name, at, time, room, icon: Icon, ...label }) => (
            <li key={key} className="flex flex-wrap items-center gap-3 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-highlight text-brand">
                <Icon size={18} aria-hidden="true" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere sm:flex-row sm:items-baseline sm:gap-3">
                <span className="text-sm font-semibold">{label[language]}</span>
                {name && <span className="text-sm">{name}</span>}
                <span className="type-caption text-slate-600">{bg ? 'Стая' : 'Room'} {room}</span>
              </div>
              <time dateTime={at} className="text-sm tabular-nums text-slate-600">{time}</time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="type-body flex items-center gap-3 p-5 text-slate-600">
          <History className="shrink-0 text-brand" aria-hidden="true" />
          {failed ? (bg ? 'Действията не се заредиха.' : 'Could not load recent activity.')
            : loading ? (bg ? 'Зареждане…' : 'Loading activity…')
            : (bg ? 'Все още няма настанявания или напускания.' : 'No check-ins or checkouts yet.')}
        </p>
      )}
    </section>
  )
}
