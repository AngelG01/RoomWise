import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { currentAccount, postAuth, type Account } from './auth'
import HotelSetupPage from './HotelSetupPage'
import AccountHotels from './AccountHotels'
import Wordmark from './components/Wordmark'
import Button from './components/Button'
import { useLanguage } from './language'

function redirectToLogin() {
  window.location.replace('/login/')
}

export default function AccountPage({ onSignedOut = redirectToLogin }: { onSignedOut?: () => void }) {
  const { language, changeLanguage } = useLanguage()
  const [account, setAccount] = useState<Account | null>(null)
  const [adding, setAdding] = useState(() => new URLSearchParams(location.search).get('add') === '1')
  const [hidden, setHidden] = useState(false)
  const [failed, setFailed] = useState(false)
  const [logoutState, setLogoutState] = useState<'idle' | 'pending' | 'failed'>('idle')
  const pending = useRef(false)
  const check = useRef<AbortController | null>(null)
  const bg = language === 'bg'

  useEffect(() => {
    function verify() {
      if (pending.current) return
      check.current?.abort()
      const controller = new AbortController()
      check.current = controller
      currentAccount(controller.signal).then(value => {
        if (controller.signal.aborted) return
        setAccount(value)
        setHidden(false)
        setFailed(false)
        if (!value) onSignedOut()
      }).catch(() => {
        if (!controller.signal.aborted) {
          setAccount(null)
          setHidden(false)
          setFailed(true)
        }
      })
    }

    function hide() {
      check.current?.abort()
      // Remove personal details before the browser caches the page for Back.
      flushSync(() => setHidden(true))
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) verify()
    }
    function visibilityChanged() {
      if (document.hidden) hide()
      else verify()
    }
    verify()
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)
    document.addEventListener('visibilitychange', visibilityChanged)
    const timer = window.setInterval(() => {
      if (!document.hidden && !check.current?.signal.aborted) verify()
    }, 60_000)
    return () => {
      check.current?.abort()
      window.clearInterval(timer)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
      document.removeEventListener('visibilitychange', visibilityChanged)
    }
  }, [onSignedOut])

  async function signOut() {
    if (pending.current) return
    pending.current = true
    check.current?.abort()
    setAccount(null)
    setLogoutState('pending')
    try {
      const response = await postAuth('logout', {})
      if (response.status !== 204) throw new Error('Sign-out failed')
      onSignedOut()
    } catch {
      setLogoutState('failed')
    } finally {
      pending.current = false
    }
  }

  function finishSetup(selectedLanguage: typeof language, id?: number) {
    changeLanguage(selectedLanguage)
    const url = new URL(location.href)
    url.searchParams.delete('add')
    if (id !== undefined) url.searchParams.set('hotel', String(id))
    history.replaceState(history.state, '', url)
    setAdding(false)
  }

  if (account && (adding || !account.hotels.length) && logoutState === 'idle') {
    return (
      <div hidden={hidden}>
        <HotelSetupPage key={account.email} onSignOut={signOut} onExpired={onSignedOut}
          onCancel={account.hotels.length ? finishSetup : undefined}
          onCreated={(hotel, selectedLanguage) => {
            finishSetup(selectedLanguage, hotel.id)
            check.current?.abort()
            check.current = null
            setAccount(current => {
              if (current?.email !== account.email || current.hotels.some(item => item.id === hotel.id)) return current
              return { ...current, hotels: [...current.hotels, hotel] }
            })
          }} />
      </div>
    )
  }
  if (hidden) return null

  if (account && logoutState === 'idle') {
    return <AccountHotels key={account.email} account={account} language={language}
      onHotelSaved={({ id, name, city }) => {
        setAccount(current => current?.email === account.email ? {
          ...current, hotels: current.hotels.map(item => item.id === id ? { id, name, city } : item),
        } : current)
      }}
      changeLanguage={changeLanguage} onSignOut={signOut} onSignedOut={onSignedOut} />
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-5 text-center">
      <h1 className="text-[1.75rem]"><Wordmark /></h1>
      {logoutState === 'failed' ? (
        <p role="alert">{bg ? 'Изходът не е потвърден. Опитайте отново.' : 'Could not confirm sign-out. Please try again.'}</p>
      ) : logoutState === 'pending' ? (
        <p role="status">{bg ? 'Излизане…' : 'Signing out…'}</p>
      ) : failed ? (
        <>
          <p role="alert">{bg ? 'Неуспешна проверка на сесията.' : 'Could not verify your session.'}</p>
          <Button onClick={() => window.location.reload()}>{bg ? 'Опитайте отново' : 'Try again'}</Button>
        </>
      ) : (
        <p role="status">{bg ? 'Проверка на сесията…' : 'Checking your session…'}</p>
      )}
      {(logoutState !== 'idle' || failed) && (
        <Button onClick={signOut} loading={logoutState === 'pending'} variant="secondary">
          {bg ? 'Изход' : 'Sign out'}
        </Button>
      )}
    </main>
  )
}
