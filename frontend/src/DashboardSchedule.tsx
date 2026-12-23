import { useState } from 'react'
import type { Language } from './language'
import type { StaySchedule } from './useDashboard'

type Props = { language: Language; schedule?: StaySchedule; failed: boolean; refresh: () => void }

export default function DashboardSchedule({ language, schedule, failed, refresh }: Props) {
  const [selected, select] = useState<keyof StaySchedule>('arrivals')
  const bg = language === 'bg'
  const labels = bg
    ? { arrivals: 'Пристигания', departures: 'Заминавания', upcoming: 'Предстоящи' }
    : { arrivals: 'Arrivals', departures: 'Departures', upcoming: 'Upcoming' }
  const caption = {
    arrivals: bg ? 'Днес · Очакват настаняване' : 'Today · Awaiting check-in',
    departures: bg ? 'Днес · Очакват освобождаване' : 'Today · Awaiting checkout',
    upcoming: bg ? 'Потвърдени пристигания през следващите 7 дни' : 'Confirmed arrivals in the next 7 days',
  }
  const day = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const rows = schedule?.[selected]
  return (
    <section aria-labelledby="schedule-title" className="mt-5 rounded-panel border border-line bg-surface shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 id="schedule-title" className="type-section">{bg ? 'График на престоя' : 'Stay schedule'}</h2>
        <div className="grid w-full grid-cols-3 gap-1 sm:flex sm:w-auto sm:flex-wrap">
          {(['arrivals', 'departures', 'upcoming'] as const).map(key =>
            <button type="button" key={key} aria-pressed={selected === key} onClick={() => select(key)}
              className={'min-h-10 rounded-control px-1 py-1 text-xs font-semibold wrap-anywhere motion-safe:transition-colors sm:px-3 sm:text-sm ' +
                (selected === key ? 'bg-brand text-white' : 'text-muted hover:bg-highlight')}>
              {labels[key]} {!failed && schedule && <span className="block tabular-nums sm:ml-1 sm:inline">{schedule[key].length}</span>}
            </button>)}
        </div>
      </div>
      <div className="px-5 py-4 text-sm" aria-live="polite">
        {failed ? <p>{bg ? 'Графикът не е зареден.' : 'Could not load the schedule.'}
          <button type="button" onClick={refresh} className="ml-2 font-semibold text-brand hover:underline">
            {bg ? 'Опитай отново' : 'Retry'}
          </button></p>
        : !rows ? <p className="text-muted">{bg ? 'Зареждане на графика…' : 'Loading schedule…'}</p>
        : <>
          <p className="text-muted">{caption[selected]}</p>
          {rows.length ? <ul className="mt-2 max-h-80 divide-y divide-line overflow-y-auto">
            {rows.map(row => <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 wrap-anywhere">
              <span className="rounded-[7px] bg-highlight px-3 py-1 font-medium text-brand">{bg ? 'Стая' : 'Room'} {row.room}</span>
              <span className="font-medium">{row.name}</span>
              <span className="text-muted sm:ml-auto">
                <time dateTime={row.arrival}>{day.format(new Date(row.arrival))}</time>
                {' – '}<time dateTime={row.departure}>{day.format(new Date(row.departure))}</time>
              </span>
            </li>)}
          </ul> : <p className="mt-2">{bg ? 'Няма стаи за показване.' : 'No rooms scheduled.'}</p>}
        </>}
      </div>
    </section>
  )
}
