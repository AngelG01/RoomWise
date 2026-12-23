import { useId } from 'react'
import { ChartColumn } from 'lucide-react'
import type { Language } from './language'
import type { Statistics } from './useDashboard'

type Counts = Pick<Statistics, 'occupied' | 'in_service'>
type Props = {
  language: Language
  today?: Counts
  timeZone?: string
  localDate?: string
  history?: Record<string, Counts>
  sampleDate?: string
  loading?: boolean
  failed?: boolean
}

export default function OccupancyChart({
  language, today, timeZone, localDate, history, sampleDate, loading, failed,
}: Props) {
  const id = useId()
  const bg = language === 'bg'
  const locale = bg ? 'bg-BG' : 'en-GB'
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  // Use UTC for calendar arithmetic after determining the hotel's local date.
  const end = sampleDate ?? localDate ?? new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date())
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(end + 'T00:00:00Z')
    day.setUTCDate(day.getUTCDate() + i - 6)
    const key = day.toISOString().slice(0, 10)
    const counts = i === 6 ? today : history?.[key]
    const ratio = counts?.in_service && counts.occupied != null ? counts.occupied / counts.in_service : null
    return { day, key, counts, ratio }
  })
  const unavailable = bg ? 'Няма данни' : 'Unavailable'
  const empty = bg ? 'Заетостта ще се показва тук, когато има данни за настаняванията.'
    : 'Occupancy will appear here when check-in data is available.'

  return (
    <section aria-labelledby={id} aria-busy={loading}
      className="mt-5 min-w-0 rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 id={id} className="type-section">{bg ? 'Заетост' : 'Occupancy'}</h2>
        <span className="type-caption text-muted">{bg ? 'Последни 7 дни' : 'Last 7 days'}</span>
      </div>
      {failed || loading || days.every(day => day.ratio === null) ? (
        <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
          <ChartColumn className="text-brand" size={28} aria-hidden="true" />
          <p className="type-body text-slate-600">{failed ? (bg ? 'Грешка при зареждане на заетостта.' : 'Could not load occupancy.')
            : loading ? (bg ? 'Зареждане…' : 'Loading…') : empty}</p>
        </div>
      ) : <>
        <p className="mt-2 text-sm text-slate-600">
          {sampleDate && (bg ? 'Примерни данни · ' : 'Sample data · ')}
          {date.formatRange(days[0].day, days[6].day)}
        </p>
        <ol className="mt-13 grid grid-cols-7 gap-1 text-center text-[10px] tabular-nums min-[375px]:text-[11px] sm:text-xs">
          {days.map(({ day, key, counts, ratio }, i) => {
            const value = ratio === null ? '—' : percent.format(ratio)
            const detail = ratio === null || !counts ? unavailable : bg
              ? `${counts.occupied} от ${counts.in_service} стаи` : `${counts.occupied} of ${counts.in_service} rooms`
            return (
              <li key={key} className="min-w-0">
                <div className="relative mx-auto flex h-48 max-w-8 items-end rounded-t-md bg-workspace sm:h-56">
                  <div className={i === 6 ? 'w-full rounded-t-md bg-brand' : 'w-full rounded-t-md bg-[#83b8a7]'}
                    style={{ height: (ratio ?? 0) * 100 + '%' }}>
                    <span className="relative bottom-1 block -translate-y-full font-semibold">{value}</span>
                  </div>
                </div>
                <time dateTime={key} className="mt-3 block text-slate-600">
                  <span aria-hidden="true">{day.getUTCDate()}</span>
                  <span className="sr-only">{date.format(day)} · {detail}</span>
                </time>
                {i === 6 && !sampleDate && <span className="font-semibold text-brand">{bg ? 'Сега' : 'Live'}</span>}
              </li>
            )
          })}
        </ol>
        {days.some(day => day.ratio === null) && <p className="type-caption mt-2 text-muted">— {unavailable}</p>}
      </>}
    </section>
  )
}
