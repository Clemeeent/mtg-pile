interface Props {
  supported: boolean
  enabled: boolean
  listening: boolean
  onToggle: () => void
}

/** The square that sits immediately right of the entry input. */
export function VoiceButton({ supported, enabled, listening, onToggle }: Props) {
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onToggle}
      disabled={!supported}
      aria-pressed={enabled}
      aria-label="Voice entry"
      title={
        supported
          ? 'Voice entry (⌥V) — say "LTC 348", or just the number when a set is locked'
          : 'This browser has no Web Speech API — try Chrome or Edge'
      }
      className={`relative flex w-[52px] shrink-0 items-center justify-center rounded-xl border transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
        enabled
          ? 'border-red-500/50 bg-red-500/15 text-red-300'
          : 'border-ink-600 bg-ink-900 text-ink-500 hover:border-ink-500 hover:text-ink-200'
      }`}
    >
      {/* Mic glyph, drawn rather than an emoji so it inherits colour cleanly. */}
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
        <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
        <path
          d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      {enabled && listening && (
        <span className="absolute top-1.5 right-1.5 flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-400" />
        </span>
      )}
    </button>
  )
}
