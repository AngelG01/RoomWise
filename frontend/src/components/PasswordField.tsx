import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import Input from './Input'

type Props = {
  text: { password: string; confirm: string; hint: string; show: string; hide: string }
  confirm?: boolean
  error?: string
}

export default function PasswordField({ text, confirm = false, error }: Props) {
  const [visible, setVisible] = useState(false)
  const label = confirm ? text.confirm : text.password
  const Icon = visible ? EyeOff : Eye

  return (
    <div>
      <div className="relative">
        <Input label={label} type={visible ? 'text' : 'password'} autoComplete="new-password"
          name={confirm ? 'confirm' : 'password'} aria-required="true" aria-invalid={!!error}
          className="pr-12" aria-describedby={error ? (confirm ? 'confirm-error' : 'password-error') : confirm ? undefined : 'password-hint'} />
        <button type="button" onClick={() => setVisible(!visible)}
          aria-label={`${visible ? text.hide : text.show}: ${label}`}
          className="absolute right-0 bottom-0 grid size-11 cursor-pointer place-items-center rounded-control text-muted hover:text-brand focus-visible:outline-brand">
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
      {error ? (
        <p role="alert" id={confirm ? 'confirm-error' : 'password-error'} className="type-caption mt-1.5 text-red-700">{error}</p>
      ) : !confirm && <p id="password-hint" className="type-caption mt-1.5 text-muted">{text.hint}</p>}
    </div>
  )
}
