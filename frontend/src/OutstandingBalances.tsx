import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'
import { apiBase } from './auth'
import type { Language } from './language'

const statuses = {
  checked_out: { en: 'Checked out', bg: 'Напуснали', color: 'bg-rose-50 text-rose-800' },
  checked_in: { en: 'Checked in', bg: 'Настанени', color: 'bg-highlight text-brand' },
  confirmed: { en: 'Confirmed', bg: 'Потвърдена', color: 'bg-slate-100 text-slate-700' },
}
type Balance = {
  id: number
  guest: string
  rooms: string[]
  arrival: string
  departure: string
  status: keyof typeof statuses
  currency: string
  balance: string
}
type Page = { count: number; results: Balance[]; next: string | null; previous: string | null }
type Props = {
  hotelId: string
  language: Language
  onSignedOut: () => void
  onOpen: (id: number) => void
  paymentRevision: number
}

export default function OutstandingBalances({ hotelId, language, onSignedOut, onOpen, paymentRevision }: Props) {
  const bg = language === 'bg'
  const title = bg ? 'Неплатени суми по резервации' : 'Outstanding balances'
  const locale = bg ? 'bg-BG' : 'en-IE'
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const [page, setPage] = useState(1)
  const [checkedOutOnly, setCheckedOutOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [guest, setGuest] = useState('')
  const query = search.trim()
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<Page | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (query === guest) return
    const timer = window.setTimeout(() => {
      setGuest(query)
      setPage(1)
      setData(null)
    }, query ? 300 : 0)
    return () => window.clearTimeout(timer)
  }, [query, guest])

  useEffect(() => {
    const controller = new AbortController()
    const reload = () => setRevision(value => value + 1)
    async function load() {
      setFailed(false)
      const params = new URLSearchParams({ page: String(page) })
      if (checkedOutOnly) params.set('checked_out_only', 'true')
      if (guest) params.set('guest', guest)
      const response = await fetch(`${apiBase}/hotels/${hotelId}/payments/outstanding/?${params}`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if (response.status === 401 || response.status === 403) return onSignedOut()
      // Settling a reservation in another tab can remove the last page.
      if (response.status === 404 && page > 1) {
        setData(null)
        setPage(1)
        return
      }
      if (!response.ok) throw new Error('Could not load balances')
      const result: Page = await response.json()
      if (!Array.isArray(result.results)) throw new Error('Invalid balances')
      if (!controller.signal.aborted) setData(result)
    }
    load().catch(() => {
      if (!controller.signal.aborted) {
        setData(null)
        setFailed(true)
      }
    })
    window.addEventListener('focus', reload)
    return () => {
      controller.abort()
      window.removeEventListener('focus', reload)
    }
  }, [hotelId, page, checkedOutOnly, guest, revision, paymentRevision, onSignedOut])

  function goTo(next: number) {
    setData(null)
    setPage(next)
  }

  const action = 'cursor-pointer font-semibold text-brand hover:underline disabled:invisible'
  const columns = bg ? ['Гост', 'Стаи', 'Престой', 'Статус', 'За плащане'] : ['Guest', 'Rooms', 'Stay', 'Status', 'Balance due']

  return (
    <section className="overflow-hidden rounded-panel border border-line bg-surface text-sm shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="type-section flex items-center gap-2">
          {title}
          {data && <span className="rounded-full bg-highlight px-2 py-0.5 text-xs text-brand">{data.count}</span>}
        </h2>
        <div className="relative w-full sm:ml-auto sm:w-60">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-3 left-3 text-muted" />
          <input type="text" role="searchbox" maxLength={301} autoComplete="off"
            aria-label={bg ? 'Търсене по име на гост' : 'Search by guest name'}
            placeholder={bg ? 'Търсене по име на гост' : 'Search by guest name'}
            value={search} onChange={event => setSearch(event.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-9 placeholder:text-muted focus:border-brand focus:outline-2 focus:outline-brand" />
          {search && <button type="button" aria-label={bg ? 'Изчисти търсенето' : 'Clear guest search'}
            onClick={() => setSearch('')} className="absolute top-0 right-0 grid size-10 cursor-pointer place-items-center text-muted hover:text-brand">
            <X size={16} aria-hidden="true" />
          </button>}
        </div>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 font-medium has-checked:border-brand has-checked:bg-highlight has-checked:text-brand">
          <input type="checkbox" className="size-4 cursor-pointer accent-brand" checked={checkedOutOnly}
            onChange={event => {
              setCheckedOutOnly(event.target.checked)
              goTo(1)
            }} />
          {bg ? 'Само напуснали гости' : 'Checked out only'}
        </label>
      </div>
      {failed ? (
        <div role="alert" className="p-5">
          {bg ? 'Неуспешно зареждане на сумите.' : 'Could not load outstanding balances.'}
          <button className={action + ' ml-3'} onClick={() => setRevision(value => value + 1)}>
            {bg ? 'Опитайте отново' : 'Try again'}
          </button>
        </div>
      ) : !data ? (
        <p role="status" className="p-5 text-muted">{bg ? 'Зареждане…' : 'Loading balances…'}</p>
      ) : !data.results.length && guest ? (
        <p role="status" className="p-5 text-muted">
          {bg ? 'Няма неплатени суми за това име при избраните филтри.' : 'No outstanding balances match this name and the current filters.'}
        </p>
      ) : !data.results.length && checkedOutOnly ? (
        <p role="status" className="p-5 text-muted">
          {bg ? 'Няма неплатени суми след напускане.' : 'No outstanding balances after checkout.'}
        </p>
      ) : !data.results.length ? (
        <p className="p-5 text-muted">{bg ? 'Няма неплатени суми.' : 'No outstanding balances.'}</p>
      ) : (
        <>
          <table aria-label={title} className="block w-full text-left md:table">
            <thead className="sr-only bg-workspace text-muted md:not-sr-only">
              <tr>{columns.map(label => <th key={label} scope="col" className="px-4 py-3 font-medium last:text-right">{label}</th>)}</tr>
            </thead>
            <tbody className="block divide-y divide-line md:table-row-group">
              {data.results.map(row => {
                const status = statuses[row.status]
                return (
                  <tr key={row.id} onClick={() => onOpen(row.id)}
                    className="grid cursor-pointer grid-cols-[1fr_auto] items-center gap-1 p-4 transition-colors hover:bg-workspace focus-within:bg-workspace md:table-row md:*:p-4">
                    <th scope="row" className="wrap-anywhere font-semibold">
                      <button type="button" aria-haspopup="dialog"
                        aria-label={`${bg ? 'Отвори резервация' : 'Open reservation'} #${row.id} · ${row.guest}`}
                        className="cursor-pointer text-left text-brand underline decoration-brand/40 underline-offset-4">
                        {row.guest}
                      </button>
                    </th>
                    <td className="col-start-1 wrap-anywhere text-muted">
                      <span className="md:hidden">{columns[1]} · </span>{row.rooms.join(', ')}
                    </td>
                    <td className="col-span-2 row-start-3 text-muted">
                      {dates.formatRange(new Date(row.arrival), new Date(row.departure))}
                    </td>
                    <td className="col-start-2 row-start-2 text-right md:text-left">
                      <span className={`inline-block whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${status.color}`}>
                        {status[language]}
                      </span>
                    </td>
                    <td className="col-start-2 row-start-1 text-right font-semibold tabular-nums">
                      {Number(row.balance).toLocaleString(locale, { style: 'currency', currency: row.currency })}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {(data.previous || data.next) && (
            <nav aria-label={title} className="flex items-center justify-between border-t border-line p-4">
              <button className={action} disabled={!data.previous} onClick={() => goTo(page - 1)}>{bg ? 'Назад' : 'Previous'}</button>
              <span>{bg ? 'Страница' : 'Page'} {page}</span>
              <button className={action} disabled={!data.next} onClick={() => goTo(page + 1)}>{bg ? 'Напред' : 'Next'}</button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
