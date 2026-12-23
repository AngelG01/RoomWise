import { useEffect, useState } from 'react'
import { apiBase, writeWithCsrf } from './auth'
import Button from './components/Button'
import AddRoomForm, { type RoomEdit } from './AddRoomForm'
import type { Language } from './language'
import RoomTypesEditor, { type Action, type Details, type RoomType, type SaveError } from './RoomTypesEditor'

type Props = { hotelId: string; language: Language; onSignedOut: () => void; addRoom?: boolean; edit?: RoomEdit }
type Inventory = { rows: RoomType[]; currency: string }

export default function RoomTypesPage({ hotelId, language, onSignedOut, addRoom, edit }: Props) {
  const [inventory, setInventory] = useState<Inventory | null>(null)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const hotel = `hotels/${hotelId}`
  const path = `${hotel}/room-types`
  const bg = language === 'bg'

  function reload() {
    setFailed(false)
    setInventory(null)
    setRevision(value => value + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    async function read(url: string) {
      const response = await fetch(`${apiBase}/${url}`, {
        cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (!response.ok) {
        if (!controller.signal.aborted && [401, 403].includes(response.status)) onSignedOut()
        throw new Error('Hotel request failed')
      }
      return response.json()
    }

    async function load() {
      const { currency } = await read(hotel + '/')
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Invalid currency')
      const rows: RoomType[] = []
      for (let page = 1; ; page++) {
        const { results, next } = await read(path + '/?page=' + page)
        for (const { id, name, default_nightly_rate } of results) {
          rows.push({ id, en: name, bg: name, rate: Number(default_nightly_rate) })
        }
        if (!next) break
      }
      if (!controller.signal.aborted) setInventory({ currency, rows })
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [hotel, path, revision, onSignedOut])

  async function save(action: Action, details?: Details): Promise<SaveError | null> {
    const url = action.kind === 'add' ? path : path + '/' + action.item.id
    const method = action.kind === 'add' ? 'POST' : action.kind === 'edit' ? 'PATCH' : 'DELETE'
    const response = await writeWithCsrf(url, method, details)
    if (response.status === 401 || response.status === 403) {
      onSignedOut()
      return 'failed'
    }
    if (response.status === 404) return 'gone'
    if (response.status === 400) {
      const { errors } = await response.json()
      if (errors?.name?.[0]?.code === 'unique') return 'duplicate'
      if (errors?.default_nightly_rate) return 'invalid'
      if (errors?.non_field_errors?.[0]?.code === 'in_use') return 'inUse'
    }
    if (response.status !== { POST: 201, PATCH: 200, DELETE: 204 }[method]) return 'failed'
    reload()
    return null
  }

  if (failed) return (
    <div className="my-8 grid justify-items-start gap-4">
      <p role="alert">{bg ? 'Неуспешно зареждане на типовете стаи.' : 'Could not load room types.'}</p>
      <Button onClick={reload}>{bg ? 'Опитайте отново' : 'Try again'}</Button>
      {edit && <Button variant="secondary" onClick={edit.cancel}>{bg ? 'Отказ' : 'Cancel'}</Button>}
    </div>
  )
  if (!inventory) return <p role="status" className="my-8">{bg ? 'Зареждане…' : 'Loading room types…'}</p>
  if (addRoom && !inventory.rows.length) return (
    <p className="my-8" role="status">{bg ? 'Първо добавете тип стая.' : 'Add a room type first.'}</p>
  )
  if (addRoom || edit) return <AddRoomForm {...inventory} language={language} live={{ hotelId, onSignedOut, edit }} />
  return <RoomTypesEditor {...inventory} language={language} save={save} />
}
