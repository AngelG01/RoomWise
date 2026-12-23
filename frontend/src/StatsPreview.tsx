import SampleStatistics from './SampleStatistics'
import LanguageSwitcher from './components/LanguageSwitcher'
import { useLanguage } from './language'

export default function StatsPreview() {
  const { language, changeLanguage } = useLanguage()
  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="type-page">{language === 'bg' ? 'Табло · Примерни данни' : 'Dashboard · Sample data'}</h1>
        <LanguageSwitcher language={language} onChange={changeLanguage} />
      </div>
      <SampleStatistics language={language} />
    </main>
  )
}
