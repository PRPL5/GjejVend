import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'

const controlClass =
  'min-h-13 w-full rounded-control border border-field-edge bg-surface px-4 text-base text-ink transition-colors duration-150 placeholder:text-ink-3 hover:border-ink focus-visible:border-ink focus-visible:-outline-offset-1 disabled:bg-paper-2 disabled:text-ink-3 aria-invalid:border-danger'

const labelClass = 'flex flex-col gap-1.5 text-sm font-medium text-ink'

type Labelled = { label: string }

export function TextField({
  label,
  className = '',
  ...props
}: Labelled & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={labelClass}>
      {label}
      <input {...props} className={`${controlClass} ${className}`} />
    </label>
  )
}

export function SelectField({
  label,
  children,
  ...props
}: Labelled & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className={labelClass}>
      {label}
      <select {...props} className={controlClass}>
        {children}
      </select>
    </label>
  )
}

export function TextAreaField({
  label,
  ...props
}: Labelled & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className={labelClass}>
      {label}
      <textarea {...props} className={`${controlClass} py-3`} rows={3} />
    </label>
  )
}

export function FieldError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm font-medium text-danger">
      {children}
    </p>
  )
}
