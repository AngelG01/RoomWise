import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import DashboardActions from './DashboardActions'
import DashboardStayPicker from './DashboardStayPicker'
import type { Language } from './language'
import HousekeepingSummary from './HousekeepingSummary'

import useDashboard from './useDashboard'
import DashboardStats from './DashboardStats'
import DashboardSchedule from './DashboardSchedule'
import RevenueChart from './RevenueChart'
import OccupancyChart from './OccupancyChart'
import SampleStatistics from './SampleStatistics'
import RecentActivity from './RecentActivity'

type Props = { hotelId: string; timeZone?: string; language: Language; hrefFor: (id: string) => string; onSignedOut: () => void }

export default function Dashboard({ hotelId, timeZone, language, hrefFor, onSignedOut }: Props) {
  const { data, failed, loading, refresh } = useDashboard(hotelId, onSignedOut)
  const [stay, setStay] = useState<'check-in' | 'check-out' | 'checked-in' | 'checked-out' | null>(null)
  const bg = language === 'bg'
  const day = new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
  const [sampleHotel, setSampleHotel] = useState<string | null>(null)
  const sample = import.meta.env.DEV && sampleHotel === hotelId
  const date = data?.time_zone && new Intl.DateTimeFormat(bg ? 'bg-BG' : 'en-GB', { dateStyle: 'full', timeZone: data.time_zone }).format(new Date())
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 py-5 sm:py-[30px]">
        <div>
          <h1 className="hotel-page-title">{bg ? 'Табло' : 'Dashboard'}</h1>
          <p className="mt-1 text-sm text-slate-600">{date}</p>
        </div>
        <DashboardActions language={language} addRoomHref={hrefFor('add-room')} bookingHref={hrefFor('new-reservation')}
          onStayAction={action => { setSampleHotel(null); setStay(action) }} />
      </div>
      {(stay === 'check-in' || stay === 'check-out') && <DashboardStayPicker action={stay}
        hotelId={hotelId} timeZone={data?.time_zone ?? timeZone}
        language={language} onSignedOut={onSignedOut} onClose={() => setStay(null)}
        onComplete={() => { setStay(stay === 'check-out' ? 'checked-out' : 'checked-in'); refresh() }} />}
      {(stay === 'checked-in' || stay === 'checked-out') && <p role="status" className="mb-3 rounded-control bg-highlight p-3 font-semibold text-brand">
        {stay === 'checked-out' ? (bg ? 'Успешно освобождаване.' : 'Checkout complete.')
          : (bg ? 'Успешно настаняване.' : 'Check-in complete.')}
      </p>}
      {sample && (
        <div className="mb-4 rounded-control bg-amber-50 px-4 py-2 text-amber-950">
          <p className="type-caption pb-1">{bg ? 'Примерни данни · ' : 'Sample data · '}{bg
            ? 'Управлението и почистването на стаите продължават да използват реални данни.'
            : 'Room management and housekeeping still use real hotel data.'}</p>
        </div>
      )}
      {sample ? <SampleStatistics language={language} /> : <>
        <DashboardStats language={language} stats={data?.statistics} loading={loading} failed={failed} />
        {data && !failed && data.statistics && (data.statistics.in_service === 0 || Object.values(data.statistics).includes(null)) && <p className="type-caption mt-3 text-muted">
          {bg ? 'Тирето означава, че няма данни.' : 'A dash means data is unavailable.'}
        </p>}
        <DashboardSchedule key={hotelId} language={language} schedule={data?.schedule}
          failed={failed} refresh={refresh} />
        {data && <section aria-labelledby="in-house-title" className="mt-5 rounded-panel border border-line bg-surface shadow-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 id="in-house-title" className="type-section">{bg ? 'Настанени гости' : 'Checked-in guests'}</h2>
            <a href={hrefFor('reservations')} className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline">
              {bg ? 'Всички резервации' : 'All reservations'} <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
          {data.in_house?.length ? <ul className="max-h-72 divide-y divide-line overflow-y-auto px-5">
            {data.in_house.map(stay => <li key={stay.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm wrap-anywhere">
              <span className="rounded-[7px] bg-[#e8f1ed] px-3 py-1 font-[550] text-[#245948]">{bg ? 'Стая' : 'Room'} {stay.room}</span>
              <span className="font-medium">{stay.name}</span>
              <span className="text-[13px] text-muted sm:ml-auto">{bg ? 'Заминаване' : 'Departure'} · <time dateTime={stay.departure}>{day.format(new Date(stay.departure))}</time></span>
            </li>)}
          </ul> : <p className="p-5 text-sm text-muted">{bg ? 'Няма настанени гости.' : 'No guests currently checked in.'}</p>}
        </section>}
        <div className="grid gap-x-4 xl:grid-cols-[3fr_2fr]">
          <RevenueChart key={data?.revenue?.month} language={language} loading={loading}
            currency={data?.statistics?.currency ?? 'EUR'}
            series={data?.revenue && { month: data.revenue.month, dailyCents: data.revenue.daily_cents }} />
          <OccupancyChart language={language} today={data?.statistics} timeZone={data?.time_zone}
            localDate={data?.local_date} history={data?.occupancy_history}
            loading={loading} failed={failed} />
        </div>
      </>}
      <div className="mt-6 grid items-start gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(20rem,1fr)]">
        <section className="rounded-panel border border-line bg-surface shadow-panel">
          <h2 className="type-section border-b border-line px-5 py-4">{bg ? 'Управление на стаите' : 'Manage rooms'}</h2>
          <div className="grid divide-y divide-line">
            <a href={hrefFor('room-types')} className="group flex items-center justify-between gap-4 p-5 hover:bg-workspace">
              <div>
                <h3 className="font-semibold text-brand">{bg ? 'Типове стаи' : 'Room types'}</h3>
                <p className="type-body mt-1 text-slate-600">{bg ? 'Променете имената и цените за нощувка.' : 'Edit room categories and default nightly rates.'}</p>
              </div>
              <ArrowRight className="shrink-0 text-brand motion-safe:transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </a>
            <a href={hrefFor('add-room')} className="group flex items-center justify-between gap-4 p-5 hover:bg-workspace">
              <div>
                <h3 className="font-semibold text-brand">{bg ? 'Нова стая' : 'New room'}</h3>
                <p className="type-body mt-1 text-slate-600">{bg ? 'Изберете тип, капацитет и цена.' : 'Choose a type, guest capacity and price.'}</p>
              </div>
              <ArrowRight className="shrink-0 text-brand motion-safe:transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </a>
          </div>
        </section>
        <HousekeepingSummary counts={data?.housekeeping} language={language} failed={failed} loading={loading} refresh={refresh} />
      </div>
      <RecentActivity language={language} sample={sample} events={data?.activity} timeZone={data?.time_zone}
        loading={loading} failed={failed} />
      {import.meta.env.DEV && <div className="mt-5 text-brand">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-brand" checked={sample}
              onChange={event => setSampleHotel(event.target.checked ? hotelId : null)} />
            {bg ? 'Показване на примерни данни за статистиката, графиките и последните действия' : 'Show sample data for statistics, charts and recent activity'}
          </label>
      </div>}
    </>
  )
}
