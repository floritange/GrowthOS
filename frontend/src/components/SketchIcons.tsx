const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const }

export function IconStars({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M12 2.5c.3 1.2.8 2.3 1.5 3.2.7.9 1.8 1.6 3 2-.8.5-1.5 1.2-2 2.1-.6 1-1 2.1-1.2 3.2-.4-1.1-.9-2.1-1.6-3-.6-.8-1.6-1.5-2.7-2 1.2-.4 2.1-1.1 2.8-2 .5-.8.9-1.8 1.1-2.8" fill="currentColor" opacity=".15" />
      <path d="M12 2c.4 1.5 1 2.8 1.8 3.8.8 1 2 1.8 3.5 2.2-1 .6-1.8 1.4-2.4 2.4-.7 1.1-1.1 2.4-1.4 3.6-.4-1.3-1-2.5-1.8-3.5-.7-1-1.8-1.7-3.2-2.2 1.4-.5 2.5-1.3 3.2-2.3.6-.9 1-2 1.3-3.2" />
      <path d="M18 14c.2.8.5 1.5 1 2 .4.5 1 .9 1.8 1.1-.5.3-.9.7-1.2 1.2-.3.6-.6 1.2-.7 1.9-.2-.7-.5-1.3-.9-1.8-.4-.5-.9-.9-1.6-1.1.7-.3 1.3-.7 1.6-1.2z" />
      <path d="M5 15c.2.6.4 1.1.8 1.5.3.4.8.7 1.4.9-.4.2-.7.5-1 1-.2.4-.4.9-.5 1.4-.2-.5-.4-1-.7-1.4-.3-.4-.7-.7-1.3-.9.6-.2 1-.5 1.3-1z" />
    </svg>
  )
}

export function IconTree({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M12 22V8" />
      <path d="M12 8c-1-2-3.5-3.5-3.5-5.5a3.5 3.5 0 017 0C15.5 4.5 13 6 12 8z" fill="currentColor" opacity=".1" />
      <path d="M12 8c-1.2-2.2-4-3.8-4-6a4 4 0 018 0c0 2.2-2.8 3.8-4 6z" />
      <path d="M8 14c1.5-.5 2.5-1.5 4-1.5s2.5 1 4 1.5" />
      <path d="M9 18c1-.5 2-1.2 3-1.2s2 .7 3 1.2" />
    </svg>
  )
}

export function IconCalendar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <rect x="3" y="4" width="18" height="17" rx="3" fill="currentColor" opacity=".08" />
      <path d="M3.5 4.5h17c1 0 1.5.5 1.5 1.5v14c0 1-.5 1.5-1.5 1.5h-17c-1 0-1.5-.5-1.5-1.5v-14c0-1 .5-1.5 1.5-1.5z" />
      <path d="M3 9.5h18" />
      <path d="M8 2v4M16 2v4" />
      <circle cx="8" cy="14" r="1" fill="currentColor" />
      <circle cx="12" cy="14" r="1" fill="currentColor" />
      <circle cx="16" cy="14" r="1" fill="currentColor" />
    </svg>
  )
}

export function IconNote({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M4 4.5c0-1 .5-1.5 1.5-1.5h9l5 5v12.5c0 1-.5 1.5-1.5 1.5h-13c-1 0-1.5-.5-1.5-1.5z" fill="currentColor" opacity=".08" />
      <path d="M4.2 4.5c0-1 .6-1.5 1.5-1.5h8.8l5.2 5.2v12.3c0 1-.6 1.5-1.5 1.5H5.7c-1 0-1.5-.6-1.5-1.5z" />
      <path d="M14 3v4.5c0 .5.3.8.8.8H19.5" />
      <path d="M8 10h4M8 14h8M8 18h6" />
    </svg>
  )
}

export function IconPlus({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function IconSearch({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <circle cx="10.5" cy="10.5" r="6.5" fill="currentColor" opacity=".06" />
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </svg>
  )
}

export function IconSparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M12 2c.5 2.5 1.5 4.5 3.5 6 2 1.5 4 2 6.5 2.5-2.5.5-4.5 1-6.5 2.5-2 1.5-3 3.5-3.5 6-.5-2.5-1.5-4.5-3.5-6-2-1.5-4-2-6.5-2.5 2.5-.5 4.5-1 6.5-2.5 2-1.5 3-3.5 3.5-6z" fill="currentColor" opacity=".15" />
      <path d="M12 2c.5 2.5 1.5 4.5 3.5 6 2 1.5 4 2 6.5 2.5-2.5.5-4.5 1-6.5 2.5-2 1.5-3 3.5-3.5 6-.5-2.5-1.5-4.5-3.5-6-2-1.5-4-2-6.5-2.5 2.5-.5 4.5-1 6.5-2.5 2-1.5 3-3.5 3.5-6z" />
    </svg>
  )
}

export function IconTrash({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M4 6h16" />
      <path d="M6 6v13c0 1 .5 1.5 1.5 1.5h9c1 0 1.5-.5 1.5-1.5V6" />
      <path d="M9 3.5h6" />
      <path d="M10 10v6M14 10v6" />
    </svg>
  )
}

export function IconX({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function IconCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M4 12.5l5.5 5.5L20 6" />
    </svg>
  )
}

export function IconStar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.9L12 17.3l-6.1 3.4 1.4-6.9L2.2 9.1l6.9-.8z" fill="currentColor" opacity=".12" />
      <path d="M12 2.5l2.7 5.8 6.3.8-4.7 4.3 1.3 6.3-5.6-3.1-5.6 3.1 1.3-6.3-4.7-4.3 6.3-.8z" />
    </svg>
  )
}

export function IconPin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M9 4v6l-2 4h10l-2-4V4" />
      <path d="M12 17v5" />
      <path d="M8 4h8" />
    </svg>
  )
}

export function IconSend({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M3 12l18-9-9 18-2-7z" fill="currentColor" opacity=".1" />
      <path d="M3 12l18-9-9 18-2-7z" />
      <path d="M12 21l2-7 7-2" />
    </svg>
  )
}

export function IconShare({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="18" cy="18" r="3" />
      <path d="M8.5 10.5l7-3M8.5 13.5l7 3" />
    </svg>
  )
}

export function IconUser({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <circle cx="12" cy="8" r="4" fill="currentColor" opacity=".1" />
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" />
    </svg>
  )
}

export function IconLogout({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M15 3h4c1 0 1.5.5 1.5 1.5v15c0 1-.5 1.5-1.5 1.5h-4" />
      <path d="M10 17l-5-5 5-5" />
      <path d="M5 12h12" />
    </svg>
  )
}

export function IconWand({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M3 21L15 9" />
      <path d="M18.5 2.5l3 3-3 3-3-3z" fill="currentColor" opacity=".12" />
      <path d="M18.5 2.5l3 3-3 3-3-3z" />
    </svg>
  )
}

export function IconClock({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <circle cx="12" cy="12" r="9.5" fill="currentColor" opacity=".06" />
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6.5v6l4 2" />
    </svg>
  )
}

export function IconGlobe({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M3 12h18M12 2.5c-2 3-3 6-3 9.5s1 6.5 3 9.5M12 2.5c2 3 3 6 3 9.5s-1 6.5-3 9.5" />
    </svg>
  )
}

export function IconChat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M4 4.5c0-1 .5-1.5 1.5-1.5h13c1 0 1.5.5 1.5 1.5v10c0 1-.5 1.5-1.5 1.5H8l-4 4z" fill="currentColor" opacity=".08" />
      <path d="M4.2 4.5c0-1 .6-1.5 1.5-1.5h12.6c1 0 1.5.6 1.5 1.5v10c0 1-.6 1.5-1.5 1.5H8.2L4.2 20z" />
      <path d="M8 7.5h8M8 11h5" />
    </svg>
  )
}

export function IconEye({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" fill="currentColor" opacity=".15" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

export function IconChevronDown({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

export function IconChevronRight({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

export function IconRocket({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M12 2c-2 4-3 7-3 11l-3 2 1 3h10l1-3-3-2c0-4-1-7-3-11z" fill="currentColor" opacity=".1" />
      <path d="M12 2.5c-2 3.5-3 7-3 10.5l-3 2 1 3h10l1-3-3-2c0-3.5-1-7-3-10.5z" />
      <circle cx="12" cy="11" r="1.5" fill="currentColor" />
      <path d="M7 22c.5-1.5 1.5-2 2-2M17 22c-.5-1.5-1.5-2-2-2" />
    </svg>
  )
}

export function IconScissors({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12l2.35 2.35" />
    </svg>
  )
}

export function IconBook({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M4 4.5c0-1 .5-1.5 1.5-1.5H11v18H5.5c-1 0-1.5-.5-1.5-1.5z" fill="currentColor" opacity=".06" />
      <path d="M4 4.5c0-1 .5-1.5 1.5-1.5H12v18H5.5c-1 0-1.5-.5-1.5-1.5z" />
      <path d="M12 3h6.5c1 0 1.5.5 1.5 1.5v15c0 1-.5 1.5-1.5 1.5H12" />
    </svg>
  )
}

export function IconTarget({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="5.5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  )
}

export function IconZap({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M13 2L3 14h9l-1 8 10-12h-9z" fill="currentColor" opacity=".12" />
      <path d="M13 2L3 14h9l-1 8 10-12h-9z" />
    </svg>
  )
}

export function IconArrowRight({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M5 12h14M14 6l6 6-6 6" />
    </svg>
  )
}

export function IconExternalLink({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M18 13v6c0 1-.5 1.5-1.5 1.5h-12c-1 0-1.5-.5-1.5-1.5v-12c0-1 .5-1.5 1.5-1.5H11" />
      <path d="M15 3h6v6M10 14L21 3" />
    </svg>
  )
}

export function IconLock({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" opacity=".08" />
      <path d="M5.5 11.5h13c1 0 1.5.5 1.5 1.5v6.5c0 1-.5 1.5-1.5 1.5h-13c-1 0-1.5-.5-1.5-1.5V13c0-1 .5-1.5 1.5-1.5z" />
      <path d="M8 11V7c0-2.2 1.8-4 4-4s4 1.8 4 4v4" />
    </svg>
  )
}

export function IconPlay({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...S}>
      <path d="M6 4l14 8-14 8z" fill="currentColor" opacity=".12" />
      <path d="M6.5 4.5l13 7.5-13 7.5z" />
    </svg>
  )
}

export function IconLoader({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`animate-spin ${className || ''}`} {...S}>
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  )
}
