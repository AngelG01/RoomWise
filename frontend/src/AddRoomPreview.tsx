import AddRoomForm from './AddRoomForm'
import { samples } from './RoomTypesPreview'
import type { Language } from './language'

export default function AddRoomPreview({ language }: { language: Language }) {
  return <AddRoomForm language={language} rows={samples} currency="EUR" />
}
