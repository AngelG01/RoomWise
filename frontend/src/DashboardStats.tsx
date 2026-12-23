import { BedDouble, Coins, DoorOpen, FileText } from 'lucide-react'
import type { Language } from './language'
import type { Statistics } from './useDashboard'

type Props = { language: Language; stats?: Statistics; loading?: boolean; failed?: boolean }

export default function DashboardStats({ language, stats, loading, failed }: Props) {
  const bg = language === 'bg'
  const locale = bg ? 'bg-BG' : 'en-IE'
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const money = new Intl.NumberFormat(locale, {
    style: 'currency', currency: stats?.currency ?? 'EUR', minimumFractionDigits: 0,
  })
  const occupied = stats?.occupied
  const capacity = stats?.in_service
  const unavailable = bg ? 'Няма данни' : 'No data yet'
  const cards = [
    {
      icon: BedDouble, title: bg ? 'Заетост' : 'Occupancy',
      value: capacity && occupied != null ? percent.format(occupied / capacity) : null,
      detail: capacity === undefined ? unavailable : occupied == null
        ? (bg ? `Стаи в експлоатация: ${capacity}` : `Rooms in service: ${capacity}`)
        : (bg ? `${occupied} от ${capacity} стаи` : `${occupied} of ${capacity} rooms`),
    },
    {
      icon: DoorOpen, title: bg ? 'Свободни стаи' : 'Available rooms',
      value: stats?.available, detail: bg ? 'За тази нощ' : 'For tonight',
    },
    {
      icon: Coins, title: bg ? 'Приходи за деня' : 'Today’s revenue',
      value: stats?.net_received_today == null ? null : money.format(Number(stats.net_received_today)),
      detail: bg ? 'Плащания и депозити минус върнати суми' : 'Payments and deposits minus refunds',
    },
    {
      icon: FileText, title: bg ? 'За плащане' : 'Outstanding',
      value: stats?.outstanding == null ? null : money.format(Number(stats.outstanding)),
      detail: bg ? 'Включва и бъдещи потвърдени престои' : 'Includes future confirmed stays',
    },
  ]

  return (
    <dl aria-busy={loading} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {cards.map(({ icon: Icon, title, value, detail }) => (
        <div key={title} className="min-w-0 rounded-panel border border-line bg-surface p-3 shadow-panel sm:px-[19px] sm:py-[18px]">
          <dt className="flex flex-col items-start gap-2 text-[13px] font-medium text-[#41585a] sm:flex-row-reverse sm:items-center sm:justify-between sm:text-sm">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-highlight text-brand">
              <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
            </span>
            {title}
          </dt>
          <dd className="mt-1">
            {loading ? <span className="my-2 block h-7 w-20 rounded bg-slate-100 motion-safe:animate-pulse" /> : (
              <span className="block text-2xl font-[550] tracking-[-0.04em] tabular-nums [overflow-wrap:anywhere] sm:text-[31px] sm:leading-9">
                {value ?? <><span aria-hidden="true" className="text-slate-400">—</span><span className="sr-only">{unavailable}</span></>}
              </span>
            )}
            <span className="mt-1.5 block text-xs leading-[1.4] text-slate-600">
              {failed ? (bg ? 'Грешка при зареждане' : 'Could not load') : loading ? (bg ? 'Зареждане…' : 'Loading…') : detail}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
