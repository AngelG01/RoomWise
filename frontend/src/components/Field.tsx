import { useId, type ReactNode } from 'react'

export type FieldProps = {
  label: string
  hint?: string
  error?: string
  required?: boolean
  id?: string
  'aria-describedby'?: string
}

type ControlProps = {
  id: string
  className: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

export default function Field({
  label, hint, error, required, id, children, 'aria-describedby': description,
}: FieldProps & { children: (props: ControlProps) => ReactNode }) {
  const generatedId = useId()
  const controlId = id ?? generatedId
  const message = error || hint
  const messageId = `${controlId}-message`
  const describedBy = [description, message && messageId].filter(Boolean).join(' ')

  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={controlId} className="text-sm font-medium">
        {label}
        {required && <span aria-hidden="true" className="ml-1 text-red-700">*</span>}
      </label>
      {children({
        id: controlId,
        'aria-describedby': describedBy || undefined,
        ...(error && { 'aria-invalid': true }),
        className: `min-h-11 w-full min-w-0 rounded-control border bg-surface px-3 py-2 text-base
          placeholder:text-muted focus:outline-2 focus:outline-offset-1 sm:text-sm
          disabled:cursor-not-allowed disabled:bg-workspace disabled:text-muted
          motion-safe:transition-colors ${error
            ? 'border-red-700 focus:outline-red-700'
            : 'border-slate-300 focus:border-brand focus:outline-brand'}`,
      })}
      {message && (
        <p id={messageId} role={error ? 'alert' : undefined}
          className={`type-caption ${error ? 'text-red-700' : 'text-muted'}`}>
          {message}
        </p>
      )}
    </div>
  )
}
