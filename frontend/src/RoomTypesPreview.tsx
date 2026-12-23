import { useRef, useState } from 'react'
import type { Language } from './language'
import RoomTypesEditor, { type Action, type Details, type RoomType } from './RoomTypesEditor'

export const samples: RoomType[] = [
  { id: 1, en: 'Single Room', bg: 'Единична стая', rate: 50 },
  { id: 2, en: 'Double Room', bg: 'Двойна стая', rate: 80 },
  { id: 3, en: 'Twin Room', bg: 'Стая с две отделни легла', rate: 80 },
  { id: 4, en: 'Triple Room', bg: 'Тройна стая', rate: 110 },
  { id: 5, en: 'Family Room', bg: 'Фамилна стая', rate: 140 },
  { id: 6, en: 'Studio', bg: 'Студио', rate: 150 },
  { id: 7, en: 'Apartment', bg: 'Апартамент', rate: 180 },
  { id: 8, en: 'Suite', bg: 'Луксозен апартамент', rate: 220 },
]

export default function RoomTypesPreview({ hotelId, language }: { hotelId: string; language: Language }) {
  const [inventory, setInventory] = useState<Record<string, RoomType[]>>({})
  const rows = inventory[hotelId] ?? samples
  const nextId = useRef(samples.length + 1)

  async function save(action: Action, details?: Details) {
    if (action.kind === 'delete') {
      setInventory({ ...inventory, [hotelId]: rows.filter(row => row.id !== action.item.id) })
    } else if (details) {
      const item = action.kind === 'edit' ? action.item : null
      const names = item && details.name === item[language] ? item : { en: details.name, bg: details.name }
      const saved = { ...names, id: item?.id ?? nextId.current++, rate: Number(details.default_nightly_rate) }
      const updated = item ? rows.map(row => row.id === item.id ? saved : row) : [...rows, saved]
      setInventory({ ...inventory, [hotelId]: updated })
    }
    return null
  }

  return <RoomTypesEditor key={hotelId} rows={rows} language={language} currency="EUR" preview save={save} />
}
