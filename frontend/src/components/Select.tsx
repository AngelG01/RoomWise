import type { ComponentPropsWithRef } from 'react'
import Field, { type FieldProps } from './Field'

type SelectProps = Omit<ComponentPropsWithRef<'select'>, 'multiple' | 'size' | 'children'> & FieldProps & {
  options: readonly { value: string; label: string; disabled?: boolean }[]
  placeholder?: string
}

export default function Select({
  label, id, hint, error, options, placeholder, className = '',
  'aria-describedby': description, ...props
}: SelectProps) {
  return (
    <Field label={label} id={id} hint={hint} error={error} required={props.required} aria-describedby={description}>
      {control => (
        <div className="relative min-w-0">
          <select
            {...props}
            {...control}
            className={`${control.className} cursor-pointer appearance-none truncate pr-10 ${className}`}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map(option => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
          <svg aria-hidden="true" viewBox="0 0 16 16" strokeWidth="1.6"
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 fill-none stroke-current text-muted">
            <path d="m3 6 5 5 5-5" />
          </svg>
        </div>
      )}
    </Field>
  )
}
