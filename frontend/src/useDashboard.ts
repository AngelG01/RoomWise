import { useEffect, useState } from 'react'
import { apiBase } from './auth'

export type Counts = Record<'clean' | 'dirty' | 'cleaning' | 'out_of_service', number>
export type Statistics = {
  currency: string
  in_service: number
  occupied: number | null
  available: number | null
  net_received_today: string | null
  received_this_month?: string
  unpaid_after_checkout?: string
  outstanding: string | null
}
type GuestRoom = { id: number; name: string; room: string }
export type StaySchedule = Record<'arrivals' | 'departures' | 'upcoming',
  (GuestRoom & { arrival: string; departure: string })[]>
export type StayEvent = GuestRoom & { event: 'checked_in_at' | 'checked_out_at' | 'transfer'; at: string }
type DashboardData = {
  housekeeping: Counts
  statistics: Statistics
  revenue: { month: string; daily_cents: number[] }
  local_date: string
  occupancy_history: Record<string, Pick<Statistics, 'occupied' | 'in_service'>>
  time_zone: string
  in_house: (GuestRoom & { departure: string })[]
  schedule: StaySchedule
  activity: StayEvent[]
}

export default function useDashboard(hotelId: string, onSignedOut: () => void) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const loading = !data && !failed
  useEffect(() => {
    const reload = () => setRevision(value => value + 1)
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(`${apiBase}/hotels/${hotelId}/dashboard/`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (controller.signal.aborted) return
      if (response.status === 401 || response.status === 403) return onSignedOut()
      if (!response.ok) throw new Error('Dashboard request failed')
      const result: DashboardData = await response.json()
      const { housekeeping } = result
      if (!(['clean', 'dirty', 'cleaning', 'out_of_service'] as const).every(key => Number.isSafeInteger(housekeeping?.[key]) && housekeeping[key] >= 0)) {
        throw new Error('Invalid housekeeping counts')
      }
      if (!controller.signal.aborted) {
        setFailed(false)
        setData(result)
      }
    }
    load().catch(() => {
      if (!controller.signal.aborted) {
        setData(null)
        setFailed(true)
      }
    })
    return () => controller.abort()
  }, [hotelId, revision, onSignedOut])

  function refresh() {
    setData(null)
    setFailed(false)
    setRevision(value => value + 1)
  }

  return { data, loading, failed, refresh }
}
