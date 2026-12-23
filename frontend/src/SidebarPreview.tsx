import { useEffect, useState } from 'react'
import { hotelLabel } from './components/HotelSwitcher'
import Header from './components/Header'
import Sidebar, { sections } from './components/Sidebar'
import { useLanguage } from './language'
import RoomTypesPreview from './RoomTypesPreview'
import AddRoomPreview from './AddRoomPreview'

const hotels = [
  { id: '1', name: 'Hotel Vitosha', city: 'Sofia' },
  { id: '4', name: 'Hotel Vitosha', city: 'Sofia' },
  { id: '2', name: 'Hotel Rila', city: 'Bansko' },
  { id: '3', name: 'Hotel Rila', city: 'Borovets' },
]

function currentSection(roomTypes: boolean) {
  const id = location.hash.slice(1) || (roomTypes ? 'rooms' : 'dashboard')
  return sections.find(section => section.id === id) ?? sections[0]
}

export default function SidebarPreview({ roomTypes = false, addRoom = false }: { roomTypes?: boolean; addRoom?: boolean }) {
  const { language, changeLanguage } = useLanguage()
  const [active, setActive] = useState(() => currentSection(roomTypes || addRoom))
  const [hotelId, setHotelId] = useState(hotels[0].id)
  const hotel = hotels.find(item => item.id === hotelId) ?? hotels[0]

  useEffect(() => {
    const update = () => setActive(currentSection(roomTypes || addRoom))
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [roomTypes, addRoom])

  return (
    <div className="flex min-h-dvh">
      <Sidebar language={language} active={active.id} />
      <div className="min-w-0 flex-1">
        <Header hotels={hotels} hotel={hotel} onHotelChange={setHotelId}
          owner="Elena Petrova" language={language} onLanguageChange={changeLanguage} />
        <main className="px-4 sm:px-6">
          {addRoom && active.id === 'rooms' ? (
            <AddRoomPreview key={hotelId} language={language} />
          ) : roomTypes && active.id === 'rooms' ? (
            <RoomTypesPreview hotelId={hotelId} language={language} />
          ) : <>
          <h1 className="type-page mt-6">{active[language]}</h1>
          <p className="type-body mt-2 text-muted">
            {language === 'bg' ? 'Преглед на навигацията' : 'Navigation preview'}
            {' · '}{hotelLabel(hotel, hotels)}
          </p>
          <a className="mt-6 inline-block text-sm font-medium text-brand hover:underline" href="/design/">
            ← {language === 'bg' ? 'Към компонентите' : 'Back to components'}
          </a>
          </>}
        </main>
      </div>
    </div>
  )
}
