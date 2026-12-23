import { useEffect, useState } from 'react'
import { apiBase } from './auth'

export const statuses = {
  clean: { en: 'Clean', bg: 'Чиста', style: 'bg-teal-50 text-teal-800' },
  dirty: { en: 'Dirty', bg: 'Мръсна', style: 'bg-red-50 text-red-800' },
  cleaning: { en: 'Cleaning', bg: 'Почиства се', style: 'bg-amber-50 text-amber-900' },
  out_of_service: { en: 'Out of service', bg: 'Извън експлоатация', style: 'bg-slate-100 text-slate-700' },
}

export type RoomStatus = keyof typeof statuses

export type Room = {
  id: number
  number: string
  room_type_id: number
  room_type_name: string
  housekeeping_status: RoomStatus
  occupied: boolean
}

export function groupRooms(rooms: Room[]) {
  const groups = new Map<number, Room[]>()
  for (const room of rooms) {
    const group = groups.get(room.room_type_id)
    if (group) group.push(room)
    else groups.set(room.room_type_id, [room])
  }
  return [...groups]
}

export default function useHotelRooms(hotelId: string, onSignedOut: () => void) {
  const [rooms, setRooms] = useState<Room[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    setRooms(null)
    async function load() {
      const inventory: Room[] = []
      for (let page = 1; ; page++) {
        const response = await fetch(apiBase + '/hotels/' + hotelId + '/rooms/?page=' + page, {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        })
        if (controller.signal.aborted) return
        if ([401, 403].includes(response.status)) return onSignedOut()
        if (!response.ok) throw new Error('Rooms unavailable')
        const result = await response.json()
        if (controller.signal.aborted) return
        inventory.push(...result.results)
        if (!result.next) break
      }
      setRooms(inventory)
    }
    load().catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [hotelId, retry, onSignedOut])

  return { rooms, failed, refresh: () => setRetry(n => n + 1), setRooms }
}
