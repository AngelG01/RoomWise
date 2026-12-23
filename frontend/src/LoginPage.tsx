import { useState, type FormEvent } from 'react'
import { postAuth, redirectToAccount } from './auth'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import Button from './components/Button'
import Input from './components/Input'
import LanguageSwitcher from './components/LanguageSwitcher'
import Wordmark from './components/Wordmark'
import { useLanguage } from './language'

const copy = {
  en: {
    title: 'Welcome back',
    intro: 'Sign in to manage your hotel.',
    email: 'Email address', password: 'Password',
    show: 'Show password', hide: 'Hide password',
    forgot: 'Forgot password?', submit: 'Sign in',
    newOwner: 'New to RoomWise?', register: 'Create account',
    preview: 'Design preview only. Use sample details.',
    submitted: 'Preview only. You haven’t been signed in.',
    emailInvalid: 'Enter a valid email address.',
    missing: 'Enter your email and password.',
    invalid: 'Incorrect email or password.',
    unavailable: 'Could not sign in. Please try again.',
  },
  bg: {
    title: 'Добре дошли отново',
    intro: 'Влезте, за да управлявате хотела си.',
    email: 'Имейл адрес', password: 'Парола',
    show: 'Покажи паролата', hide: 'Скрий паролата',
    forgot: 'Забравена парола?', submit: 'Вход',
    newOwner: 'Нямате профил?', register: 'Създайте профил',
    preview: 'Само за преглед. Използвайте примерни данни.',
    submitted: 'Това е преглед. Не сте влезли в профила си.',
    emailInvalid: 'Въведете валиден имейл адрес.',
    missing: 'Въведете имейл и парола.',
    invalid: 'Грешен имейл или парола.',
    unavailable: 'Неуспешен вход. Опитайте отново.',
  },
}

type Props = { preview?: boolean; onSuccess?: () => void }

export default function LoginPage({ preview = false, onSuccess = redirectToAccount }: Props) {
  const { language, changeLanguage } = useLanguage()
  const [visible, setVisible] = useState(false)
  const [notice, setNotice] = useState<'preview' | 'submitted' | null>(preview ? 'preview' : null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'missing' | 'emailInvalid' | 'invalid' | 'unavailable' | null>(null)
  const text = copy[language]
  const Icon = visible ? EyeOff : Eye

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (preview) return setNotice('submitted')
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const email = String(fields.get('email')).trim()
    const password = String(fields.get('password'))
    setNotice(null)
    if (!email || !password) return setError('missing')
    if (!form.checkValidity()) return setError('emailInvalid')
    setError(null)
    setBusy(true)
    try {
      const response = await postAuth('login', { email, password })
      if (response.status === 400) {
        const { errors } = await response.json()
        return setError(errors?.email ? 'emailInvalid' : 'invalid')
      }
      if (!response.ok || !(await response.json()).user?.email) return setError('unavailable')
      form.reset()
      onSuccess()
    } catch {
      setError('unavailable')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-6 sm:py-20">
      <div className="mb-4 self-end sm:absolute sm:top-5 sm:right-6">
        <LanguageSwitcher language={language} onChange={changeLanguage} />
      </div>
      <div className="mb-6 flex text-[1.75rem]"><Wordmark /></div>
      <section aria-labelledby="login-title"
        className="w-full max-w-[30rem] rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
        <h1 id="login-title" className="type-page">{text.title}</h1>
        <p className="type-body mt-1.5 text-muted">{text.intro}</p>
        <form className="mt-6 grid gap-4" noValidate onSubmit={submit} onChange={() => setError(null)}>
          <Input type="email" name="email" label={text.email} placeholder="name@example.com"
            autoComplete={preview ? 'off' : 'username'} disabled={busy} aria-required="true" />
          <div className="relative">
            <Input type={visible ? 'text' : 'password'} name="password" label={text.password} className="pr-12"
              autoComplete={preview ? 'off' : 'current-password'} disabled={busy} aria-required="true" />
            <button type="button" aria-label={visible ? text.hide : text.show}
              onClick={() => setVisible(!visible)}
              className="absolute right-0 bottom-0 grid size-11 cursor-pointer place-items-center rounded-control text-muted hover:text-brand focus-visible:outline-brand">
              <Icon size={18} aria-hidden="true" />
            </button>
          </div>
          <a href={preview ? '/design/forgot-password/' : '/forgot-password/'}
            className="-mt-1 justify-self-end rounded-sm text-sm font-medium text-brand hover:underline focus-visible:outline-brand">
            {text.forgot}
          </a>
          {error && <p role="alert" className="type-body text-red-700">{text[error]}</p>}
          <Button loading={busy} type="submit">{text.submit} <ArrowRight size={17} aria-hidden="true" /></Button>
        </form>
        <p className="type-body mt-5 text-center text-slate-600">
          {text.newOwner}{' '}
          <a className="rounded-sm font-semibold text-brand hover:underline focus-visible:outline-brand" href={preview ? '/design/register/' : '/register/'}>
            {text.register}
          </a>
        </p>
      </section>
      {notice && <p role="status" className="type-caption mt-4 text-center text-slate-600">{text[notice]}</p>}
    </main>
  )
}
