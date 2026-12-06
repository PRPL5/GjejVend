import { Link } from 'react-router-dom'

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="GjejVend"
      className={`flex min-h-11 items-center gap-2 font-display text-[1.375rem] leading-none font-extrabold tracking-[-0.045em] no-underline ${
        inverted ? 'text-surface' : 'text-ink'
      }`}
    >
      <span
        aria-hidden
        className={`relative size-7.5 shrink-0 rounded-[9px] ${inverted ? 'bg-surface' : 'bg-ink'}`}
      >
        <span className="absolute right-1.5 bottom-1.5 size-2.75 rounded-full bg-lime" />
      </span>
      <span aria-hidden>
        gjej<span className="ml-0.5 rounded-[7px] bg-lime px-1 py-0.5 text-lime-ink">vend</span>
      </span>
    </Link>
  )
}
