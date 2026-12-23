import { useEffect, useState } from 'react'
import { checkHealth } from './health'
import LanguageSwitcher from './components/LanguageSwitcher'
import Button from './components/Button'
import Wordmark from './components/Wordmark'
import { useLanguage } from './language'

const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1/'

export default function App() {
  const { language, changeLanguage, text } = useLanguage()
  const [status, setStatus] = useState<'loading' | 'connected' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    checkHealth(apiBase, controller.signal).then((ok) => {
      if (!controller.signal.aborted) setStatus(ok ? 'connected' : 'error')
    })
    return () => controller.abort()
  }, [attempt])

  function retry() {
    setStatus('loading')
    setAttempt((previous) => previous + 1)
  }

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-3 bg-workspace px-4 py-20 text-ink">
      <div className="absolute right-4 top-4 sm:right-8 sm:top-6">
        <LanguageSwitcher language={language} onChange={changeLanguage} />
      </div>
      <h1 className="flex text-[2rem]">
        <Wordmark />
      </h1>
      <div className="mt-3 w-full max-w-xs rounded-panel border border-line bg-surface px-6 py-5 shadow-panel">
        <p className="flex items-center gap-3 text-sm font-medium">
          <span className="size-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
          {text.frontend}
        </p>
        <p role="status" className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4 text-sm font-medium">
          <span
            aria-hidden="true"
            className={`size-2.5 rounded-full ${status === 'loading'
              ? 'bg-slate-400 motion-safe:animate-pulse'
              : status === 'connected' ? 'bg-emerald-600' : 'bg-red-600'}`}
          />
          {text[status]}
        </p>
        {status === 'error' && (
          <Button onClick={retry} className="mt-4 w-full">
            {text.retry}
          </Button>
        )}
      </div>
    </main>
  )
}
