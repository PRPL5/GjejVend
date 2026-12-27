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
      <svg aria-hidden viewBox="0 0 64 64" className="size-7.5 shrink-0">
        <rect width="64" height="64" rx="19" className={inverted ? 'fill-surface' : 'fill-ink'} />
        <path
          className="fill-lime"
          d="M32 58C27 50 12.5 41.5 12.5 27a19.5 19.5 0 0 1 39 0C51.5 41.5 37 50 32 58Z"
        />
        <path
          className="fill-none stroke-lime-ink"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M27.3 38.5V18.2h6.2a6.3 6.3 0 0 1 0 12.6h-6.2"
        />
      </svg>
      <span aria-hidden>
        gjej<span className="ml-0.5 rounded-[7px] bg-lime px-1 py-0.5 text-lime-ink">vend</span>
      </span>
    </Link>
  )
}
