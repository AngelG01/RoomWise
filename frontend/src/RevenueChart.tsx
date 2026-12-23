import { useId, useState } from 'react'
import { ChartNoAxesCombined } from 'lucide-react'
import type { Language } from './language'

type Props = {
  language: Language
  currency: string
  periodLabel?: string
  loading?: boolean
  // One entry per hotel-local day starting on the first, including days with no receipts.
  series?: { month: string; dailyCents: number[] }
}

export default function RevenueChart({ language, currency, series, periodLabel, loading }: Props) {
  const id = useId()
  const [active, setActive] = useState<number | null>(null)
  const bg = language === 'bg'
  const locale = bg ? 'bg-BG' : 'en-IE'
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 0 })
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const amounts = series?.dailyCents ?? []
  const count = amounts.length
  const total = amounts.reduce((sum, amount) => sum + amount, 0)
  const min = Math.min(0, ...amounts)
  const max = Math.max(0, ...amounts)
  const size = max === min ? 100 : Math.max(1, (max - min) / 4)
  const order = 10 ** Math.floor(Math.log10(size))
  const step = Math.ceil(([1, 2, 2.5, 5, 10].find(n => n * order >= size) ?? 10) * order)
  const low = Math.floor(min / step) * step
  const high = Math.ceil(max / step) * step || (low === 0 ? 4 * step : 0)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => high - i * step)
  const x = (index: number) => count === 1 ? 50 : index * 100 / (count - 1)
  const y = (value: number) => (high - value) * 100 / (high - low)
  const day = (i: number) => date.format(new Date(series!.month + '-' + String(i + 1).padStart(2, '0') + 'T00:00:00Z'))
  const point = (i: number) => day(i) + ' · ' + money.format(amounts[i] / 100)
  const path = amounts.map((value, i) => (i ? 'L' : 'M') + x(i) + ',' + y(value)).join(' ')
  const index = active ?? count - 1
  const labels = (n: number) => Array.from({ length: Math.min(count, n) }, (_, i) =>
    Math.round(i * (count - 1) / Math.max(1, Math.min(count, n) - 1)))

  return (
    <section aria-labelledby={id} className="@container mt-5 min-w-0 rounded-panel border border-line bg-surface p-5 shadow-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 id={id} className="type-section">{bg ? 'Приходи' : 'Revenue'}</h2>
        <span className="type-caption text-muted">{bg ? 'Плащания и депозити минус върнати суми' : 'Payments and deposits minus refunds'}</span>
      </div>
      {count === 0 ? (
        <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
          <ChartNoAxesCombined className="text-brand" size={28} aria-hidden="true" />
          <p role="status" className="type-body text-slate-600">{loading
            ? (bg ? 'Зареждане на приходите…' : 'Loading revenue…')
            : (bg ? 'Данните за приходите са недостъпни.' : 'Revenue data unavailable.')}</p>
        </div>
      ) : <>
        <p className="mt-1 flex flex-wrap items-baseline gap-2">
          <strong className="type-stat">{money.format(total / 100)}</strong>
          <span className="text-slate-600">{periodLabel ?? (bg ? 'този месец' : 'this month')}</span>
        </p>
        <div className="relative mb-8 ml-16 mr-5 mt-10 h-48 text-xs text-slate-600 sm:h-56">
          {ticks.map(tick => (
            <div key={tick} className="absolute w-full border-t border-line" style={{ top: y(tick) + '%' }}>
              <span className="absolute right-full mr-3 -translate-y-1/2 whitespace-nowrap">{money.format(tick / 100)}</span>
            </div>
          ))}
          <svg aria-hidden="true" className="absolute size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id={id + '-fill'} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#14b8a6" stopOpacity=".25" />
                <stop offset="1" stopColor="#14b8a6" stopOpacity=".03" />
              </linearGradient>
            </defs>
            {count > 1 && <path d={path + ' L100,' + y(0) + ' L0,' + y(0) + ' Z'} fill={`url(#${id}-fill)`} />}
            <path d={path} fill="none" stroke="var(--color-brand)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
          {amounts.map((amount, i) => (
            <span key={i} aria-hidden="true" style={{ left: x(i) + '%', top: y(amount) + '%' }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand ${active === i ? 'size-3 bg-brand ring-4 ring-highlight' : 'size-2 bg-white'}`} />
          ))}
          {[4, 8, 14].map((n, i) => (
            <div key={n} aria-hidden="true" className={['@md:hidden', 'hidden @md:block @3xl:hidden', 'hidden @3xl:block'][i]}>
              {labels(n).map(j => <span key={j} className="absolute top-full mt-3 -translate-x-1/2 whitespace-nowrap"
                style={{ left: x(j) + '%' }}>{day(j)}</span>)}
            </div>
          ))}
          {active !== null && <div role="tooltip" className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-ink px-3 py-2 font-semibold text-white"
            style={{ left: `clamp(4rem, ${x(index)}%, 100% - 4rem)`, top: `calc(${y(amounts[index])}% - 12px)` }}>
            {point(index)}
          </div>}
          <input type="range" min={0} max={count - 1} value={index} aria-valuetext={point(index)}
            aria-label={bg ? 'Дневни приходи' : 'Daily revenue'}
            className="absolute inset-0 size-full cursor-crosshair opacity-0"
            onFocus={() => setActive(index)} onBlur={() => setActive(null)}
            onChange={event => setActive(Number(event.target.value))}
            onPointerMove={event => {
              const rect = event.currentTarget.getBoundingClientRect()
              const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
              setActive(Math.round(ratio * (count - 1)))
            }}
            onPointerLeave={event => { if (event.pointerType === 'mouse') setActive(null) }} />
        </div>
      </>}
    </section>
  )
}
