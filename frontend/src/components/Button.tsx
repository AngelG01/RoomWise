import type { ComponentPropsWithoutRef } from 'react'

const variants = {
  primary: 'border-transparent bg-brand text-white enabled:hover:bg-teal-900',
  secondary: 'border-slate-300 bg-surface text-ink enabled:hover:bg-slate-100',
  danger: 'border-transparent bg-red-700 text-white enabled:hover:bg-red-800',
  ghost: 'border-transparent bg-transparent text-brand enabled:hover:bg-highlight',
}

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: keyof typeof variants
  loading?: boolean
}

export default function Button({
  variant = 'primary',
  loading = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`relative inline-flex min-h-11 items-center justify-center gap-2 rounded-control border px-4 py-2 text-sm font-semibold
        enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand
        motion-safe:transition-colors ${variants[variant]}
        ${loading ? 'cursor-wait' : 'disabled:cursor-not-allowed disabled:opacity-50'} ${className}`}
    >
      <span className={`inline-flex items-center gap-2 ${loading ? 'opacity-0' : ''}`}>
        {children}
      </span>
      {loading && (
        <span
          aria-hidden="true"
          className="absolute size-5 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
        />
      )}
    </button>
  )
}
