import { RefreshCw } from 'lucide-react'
import type { Counts } from './useDashboard'
import type { Language } from './language'

const statuses = [
  { key: 'clean', en: 'Clean', bg: 'Чисти', color: 'bg-brand text-white' },
  { key: 'dirty', en: 'Dirty', bg: 'Мръсни', color: 'bg-red-600 text-white' },
  { key: 'cleaning', en: 'Cleaning', bg: 'В процес на почистване', color: 'bg-amber-400 text-ink' },
  { key: 'out_of_service', en: 'Out of service', bg: 'Извън експлоатация', color: 'bg-slate-300 text-ink' },
] as const

type Props = { counts?: Counts; language: Language; loading: boolean; failed: boolean; refresh: () => void }

export default function HousekeepingSummary({ counts, language, loading, failed, refresh }: Props) {
  const bg = language === 'bg'
  const total = statuses.reduce((sum, { key }) => sum + (counts?.[key] ?? 0), 0)

  return (
    <section aria-labelledby="housekeeping-title" className="rounded-panel border border-line bg-surface px-5 py-3 shadow-panel">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="housekeeping-title" className="type-section">{bg ? 'Почистване' : 'Housekeeping'}</h2>
        <button type="button" onClick={refresh} disabled={loading}
          aria-label={bg ? 'Обновяване на статусите' : 'Refresh housekeeping'}
          className="-mr-2 grid size-11 cursor-pointer place-items-center rounded-control text-muted hover:bg-workspace hover:text-brand focus-visible:outline-brand">
          <RefreshCw size={17} className={loading ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
      {loading && <p role="status">{bg ? 'Зареждане…' : 'Loading room statuses…'}</p>}
      {failed && <div role="alert" className="type-body">
        {bg ? 'Статусите не се заредиха.' : 'Could not load room statuses.'}
        <button className="ml-2 cursor-pointer font-semibold text-brand hover:underline" onClick={refresh}>
          {bg ? 'Опитайте отново' : 'Try again'}
        </button>
      </div>}
      {counts && (total === 0 ? (
        <p className="type-body pb-4 text-muted">{bg ? 'Добавете стая, за да видите статуса ѝ тук.' : 'Add a room to see its housekeeping status here.'}</p>
      ) : <>
        <div aria-hidden="true" className="mb-3 flex h-8 overflow-hidden rounded-md text-xs font-semibold tabular-nums">
          {statuses.map(({ key, color }) => {
            const share = counts[key] / total * 100
            return <div key={key} style={{ width: share + '%' }} className={`grid place-items-center overflow-hidden ${color}`}>
              {share >= 15 && Math.round(share) + '%'}
            </div>
          })}
        </div>
        <dl className="divide-y divide-line text-sm">
          {statuses.map(({ key, color, ...label }) => (
            <div key={key} className="flex items-center justify-between gap-2 py-2">
              <dt className="flex items-center gap-2"><span className={`size-3 shrink-0 rounded-full ${color}`} />{label[language]}</dt>
              <dd className="font-semibold tabular-nums">{counts[key]}</dd>
            </div>
          ))}
        </dl>
      </>)}
    </section>
  )
}
