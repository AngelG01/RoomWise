import DashboardStats from './DashboardStats'
import RevenueChart from './RevenueChart'
import OccupancyChart from './OccupancyChart'
import type { Language } from './language'

const revenue = {
  month: '2026-12',
  dailyCents: [1000, 1120, 1110, 1180, 1300, 1250, 1290, 1390, 1320, 1500, 1540, 1490, 1870, 1280]
    .map(amount => amount * 100),
}

const today = { in_service: 24, occupied: 18 }
const history = Object.fromEntries([12, 15, 16, 20, 22, 21].map((occupied, i) => [
  '2026-12-' + String(i + 8).padStart(2, '0'), { in_service: 24, occupied },
]))

export default function SampleStatistics({ language }: { language: Language }) {
  return (
    <>
      <DashboardStats language={language} stats={{
        currency: 'EUR', ...today, available: 3,
        net_received_today: '1280.00', outstanding: '460.00',
      }} />
      <div className="grid gap-x-4 xl:grid-cols-[3fr_2fr]">
        <RevenueChart language={language} currency="EUR" series={revenue}
          periodLabel={language === 'bg' ? 'Примерни данни · 1–14 дек. 2026' : 'Sample data · 1–14 Dec 2026'} />
        <OccupancyChart language={language} today={today} sampleDate="2026-12-14" history={history} />
      </div>
    </>
  )
}
