import { forwardRef } from 'react'
import type { KeyboardEvent } from 'react'

interface Props {
  value: string
  /** Used by ⇧Enter; plain Enter always adds one. */
  quantity: number
  locked: boolean
  busy: boolean
  hasError: boolean
  onChange: (value: string) => void
  onQuantityChange: (quantity: number) => void
  onSubmit: (quantity: number) => void
  onToggleFoil: () => void
  onClear: () => void
}

export const EntryInput = forwardRef<HTMLInputElement, Props>(function EntryInput(
  { value, quantity, locked, busy, hasError, onChange, onQuantityChange, onSubmit, onToggleFoil, onClear },
  ref,
) {
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onSubmit(e.shiftKey ? quantity : 1)
      return
    }

    // Shortcuts that would otherwise eat characters only fire on an empty field.
    if (!value && (e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      onToggleFoil()
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      onQuantityChange(quantity + 1)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      onQuantityChange(quantity - 1)
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      onClear()
    }
  }

  return (
    <div
      className={`relative flex flex-1 items-center rounded-xl border bg-ink-900 transition-colors focus-within:border-flame-500/60 ${
        hasError ? 'border-red-800/80' : 'border-ink-600'
      }`}
    >
      {locked && (
        <span className="pointer-events-none pl-3.5 font-mono text-xl font-bold text-ink-500 select-none">
          #
        </span>
      )}
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={locked ? '348' : 'LTC 348'}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Collector number"
        aria-invalid={hasError}
        className="w-full bg-transparent px-3.5 py-3 font-mono text-2xl font-semibold tracking-wide text-ink-100 outline-none placeholder:text-ink-500"
      />
      {busy && (
        <span className="absolute right-3.5 h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink-600 border-t-flame-500" />
      )}
    </div>
  )
})
