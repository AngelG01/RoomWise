import { useState, type FormEvent } from 'react'
import { ArrowRight, CircleCheck, Link2Off } from 'lucide-react'
import { postAuth } from './auth'
import Button from './components/Button'
import LanguageSwitcher from './components/LanguageSwitcher'
import PasswordField from './components/PasswordField'
import Wordmark from './components/Wordmark'
import { useLanguage } from './language'

const copy = {
  en: {
    weak: 'Choose a less common password that differs from your email and contains more than numbers.',
    failed: 'Something went wrong. Please try again.',
    limited: 'Too many attempts. Please try again later.',
    title: 'Choose a new password',
    password: 'New password', confirm: 'Confirm new password',
    hint: 'Use at least 8 characters.', show: 'Show', hide: 'Hide',
    length: 'Use between 8 and 128 characters.',
    mismatch: 'Passwords do not match.',
    submit: 'Reset password', success: 'Password reset',
    done: 'You can now sign in with your new password.',
    login: 'Back to sign in', expired: 'This link is no longer valid',
    explanation: 'Reset links expire after one hour and can only be used once.',
    request: 'Request a new link', simulate: 'Preview an expired link',
    restart: 'Start preview again', preview: 'Preview only. Use a sample password. No changes are saved.',
  },
  bg: {
    weak: 'Изберете по-рядко срещана парола, различна от имейла ви и съдържаща не само цифри.',
    failed: 'Възникна грешка. Опитайте отново.',
    limited: 'Твърде много опити. Опитайте отново по-късно.',
    title: 'Изберете нова парола',
    password: 'Нова парола', confirm: 'Потвърдете новата парола',
    hint: 'Използвайте поне 8 символа.', show: 'Покажи', hide: 'Скрий',
    length: 'Използвайте между 8 и 128 символа.',
    mismatch: 'Паролите не съвпадат.',
    submit: 'Смяна на паролата', success: 'Паролата е сменена',
    done: 'Вече можете да влезете с новата си парола.',
    login: 'Обратно към входа', expired: 'Връзката вече не е валидна',
    explanation: 'Връзките за смяна на парола са валидни един час и могат да се използват само веднъж.',
    request: 'Заявете нова връзка', simulate: 'Преглед на изтекла връзка',
    restart: 'Преглед отначало', preview: 'Само за преглед. Използвайте примерна парола. Промените не се запазват.',
  },
}

export default function ResetPasswordPage({ preview = false }: { preview?: boolean }) {
  const { language, changeLanguage } = useLanguage()
  const [busy, setBusy] = useState(false)
  const text = copy[language]
  const params = new URLSearchParams(window.location.hash.slice(1))
  const uid = params.get('uid')
  const token = params.get('token')
  const invalid = preview ? window.location.hash === '#expired' : !uid || !token
  const [stage, setStage] = useState<'form' | 'success' | 'expired'>(
    invalid ? 'expired' : 'form',
  )
  const [error, setError] = useState<'length' | 'mismatch' | 'weak' | 'failed' | 'limited' | null>(null)
  const expired = stage === 'expired'
  const Icon = expired ? Link2Off : CircleCheck

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const password = String(data.get('password'))
    const length = Array.from(password).length
    if (!password.trim() || length < 8 || length > 128) {
      setError('length')
      form.querySelector<HTMLInputElement>('[name=password]')?.focus()
    } else if (password !== data.get('confirm')) {
      setError('mismatch')
      form.querySelector<HTMLInputElement>('[name=confirm]')?.focus()
    } else if (preview) {
      setStage('success')
    } else {
      setBusy(true)
      setError(null)
      try {
        const response = await postAuth('password-reset/confirm', {
          uid, token, password, confirm: data.get('confirm'),
        })
        if (response.status === 204) {
          window.history.replaceState(null, '', window.location.pathname)
          setStage('success')
        } else if (response.status === 400) {
          const { errors } = await response.json()
          if (errors?.token || errors?.uid) setStage('expired')
          else if (errors?.confirm) setError('mismatch')
          else setError(errors?.password ? 'weak' : 'failed')
        } else {
          setError(response.status === 429 ? 'limited' : 'failed')
        }
      } catch {
        setError('failed')
      } finally {
        setBusy(false)
      }
    }
  }

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-6 sm:py-20">
      <div className="mb-4 self-end sm:absolute sm:top-5 sm:right-6">
        <LanguageSwitcher language={language} onChange={changeLanguage} />
      </div>
      <div className="mb-6 flex text-[1.75rem]"><Wordmark /></div>
      <section aria-labelledby="reset-title" className="w-full max-w-[30rem] rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
        <div aria-live="polite">
          {stage !== 'form' && (
            <div className={`mb-4 grid size-12 place-items-center rounded-full ${expired ? 'bg-amber-100 text-amber-900' : 'bg-highlight text-brand'}`}>
              <Icon aria-hidden="true" />
            </div>
          )}
          <h1 className="type-page" id="reset-title">{stage === 'form' ? text.title : text[stage]}</h1>
          {stage !== 'form' && <p className="type-body mt-2 text-muted">{expired ? text.explanation : text.done}</p>}
        </div>
        {stage === 'form' ? (
          <form className="mt-6 grid gap-5" noValidate onSubmit={submit} onChange={() => setError(null)}>
            <fieldset disabled={busy} className="grid gap-5">
            <PasswordField text={text} error={error === 'length' || error === 'weak' ? text[error] : undefined} />
            <PasswordField text={text} confirm error={error === 'mismatch' ? text.mismatch : undefined} />
            </fieldset>
            {(error === 'failed' || error === 'limited') && <p role="alert" className="type-body text-red-700">{text[error]}</p>}
            <Button loading={busy} type="submit">{text.submit} <ArrowRight size={17} aria-hidden="true" /></Button>
          </form>
        ) : (
          <a className="mt-6 flex min-h-11 items-center justify-center rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-offset-2 focus-visible:outline-brand"
            href={(preview ? '/design' : '') + (expired ? '/forgot-password/' : '/login/')}>
            {expired ? text.request : text.login}
          </a>
        )}
      </section>
      {preview && <>
      <p className="type-caption mt-4 text-center text-slate-600">{text.preview}</p>
      <button type="button" className="min-h-11 cursor-pointer text-sm font-medium text-brand hover:underline"
        onClick={() => {
          setError(null)
          setStage(stage === 'form' ? 'expired' : 'form')
        }}>
        {stage === 'form' ? text.simulate : text.restart}
      </button>
      </>}
    </main>
  )
}
