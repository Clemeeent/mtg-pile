import { forwardRef } from 'react'
import { normalizeSetCode } from '../lib/parse'
import { SPEECH_LOCALES } from '../lib/speech'
import type { SetInfo } from '../lib/scryfall'
import { CONDITIONS, CONDITION_LABELS, LANGUAGES } from '../types'
import type { Condition, LanguageCode, StickyAttributes } from '../types'

const PILL = 'flex h-8 items-center rounded-lg border border-ink-600 bg-ink-850'

interface Props {
  sticky: StickyAttributes
  setCode: string
  setLocked: boolean
  setInfo: SetInfo | null
  quantity: number
  canUndo: boolean
  voiceEnabled: boolean
  speechLocale: string
  onSticky: (patch: Partial<StickyAttributes>) => void
  onSetCode: (value: string) => void
  onToggleLock: () => void
  onQuantity: (quantity: number) => void
  onUndo: () => void
  onSpeechLocale: (locale: string) => void
  /** Focus goes back to the entry input after any mouse interaction here. */
  onAfterChange: () => void
}

/**
 * The sticky per-pile attributes. They are set once per pile rather than per
 * card, so they stay compact and out of the way of the entry loop.
 */
export const ControlsRow = forwardRef<HTMLInputElement, Props>(function ControlsRow(
  {
    sticky,
    setCode,
    setLocked,
    setInfo,
    quantity,
    canUndo,
    voiceEnabled,
    speechLocale,
    onSticky,
    onSetCode,
    onToggleLock,
    onQuantity,
    onUndo,
    onSpeechLocale,
    onAfterChange,
  },
  setFieldRef,
) {
  const commit = (patch: Partial<StickyAttributes>) => {
    onSticky(patch)
    onAfterChange()
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* Set + lock */}
      <div
        className={`${PILL} gap-1.5 px-2 ${setLocked ? 'border-flame-500/40 bg-flame-500/8' : ''}`}
        title={setInfo?.name ?? 'Set code'}
      >
        {setInfo?.iconSvgUri ? (
          <img src={setInfo.iconSvgUri} alt="" className="h-3.5 w-3.5 opacity-85 invert" />
        ) : (
          <span className="text-[10px] font-semibold tracking-wider text-ink-500">SET</span>
        )}
        <input
          ref={setFieldRef}
          value={setCode}
          onChange={(e) => onSetCode(normalizeSetCode(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.preventDefault()
              onAfterChange()
            }
          }}
          placeholder="LTC"
          aria-label="Set code"
          autoComplete="off"
          spellCheck={false}
          className="w-11 bg-transparent font-mono text-xs font-bold tracking-wider text-ink-100 uppercase outline-none placeholder:text-ink-500"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={onToggleLock}
          aria-pressed={setLocked}
          aria-label={setLocked ? 'Unlock set' : 'Lock set'}
          title={setLocked ? 'Unlock set (⌥L) — then type "LTC 348"' : 'Lock set (⌥L) — then type just the number'}
          className={`text-[11px] transition-colors ${
            setLocked ? 'text-flame-400' : 'text-ink-500 hover:text-ink-200'
          }`}
        >
          {setLocked ? '🔒' : '🔓'}
        </button>
      </div>

      {/* Foil */}
      <button
        type="button"
        tabIndex={-1}
        onClick={() => commit({ foil: !sticky.foil })}
        aria-pressed={sticky.foil}
        title="Toggle foil — F (empty input) or ⌥F"
        className={`h-8 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
          sticky.foil
            ? 'border-transparent bg-gradient-to-r from-[#7dd3fc] via-[#f0abfc] to-[#fde68a] text-ink-950'
            : 'border-ink-600 bg-ink-850 text-ink-500 hover:border-ink-500 hover:text-ink-200'
        }`}
      >
        {sticky.foil ? '✦ Foil' : 'Foil'}
      </button>

      {/* Condition — direct select beats cycling when speed is the point. */}
      <div className={`${PILL} overflow-hidden`} role="group" aria-label="Condition">
        {CONDITIONS.map((condition: Condition) => (
          <button
            key={condition}
            type="button"
            tabIndex={-1}
            onClick={() => commit({ condition })}
            aria-pressed={sticky.condition === condition}
            title={`${CONDITION_LABELS[condition]} — cycle with ⌥C`}
            className={`h-full px-1.5 text-[11px] font-semibold transition-colors ${
              sticky.condition === condition
                ? 'bg-ink-700 text-ink-100'
                : 'text-ink-500 hover:bg-ink-800 hover:text-ink-200'
            }`}
          >
            {condition}
          </button>
        ))}
      </div>

      {/* Language */}
      <select
        value={sticky.language}
        onChange={(e) => commit({ language: e.target.value as LanguageCode })}
        tabIndex={-1}
        aria-label="Card language"
        title="Card language — toggle EN/FR with ⌥G"
        className={`${PILL} px-1.5 text-xs font-semibold text-ink-300 outline-none hover:border-ink-500`}
      >
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code} className="bg-ink-850">
            {lang.code.toUpperCase()}
          </option>
        ))}
      </select>

      {/* Quantity */}
      <div className={`${PILL} px-0.5`} title="Quantity — ⇧Enter adds this many, ↑/↓ to change">
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onQuantity(quantity - 1)}
          aria-label="Decrease quantity"
          className="px-1.5 text-sm text-ink-500 hover:text-ink-100"
        >
          −
        </button>
        <input
          type="number"
          min={1}
          value={quantity}
          onChange={(e) => onQuantity(Number(e.target.value))}
          tabIndex={-1}
          aria-label="Quantity to add"
          className="w-7 bg-transparent text-center font-mono text-xs font-bold text-ink-100 outline-none"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onQuantity(quantity + 1)}
          aria-label="Increase quantity"
          className="px-1.5 text-sm text-ink-500 hover:text-ink-100"
        >
          +
        </button>
      </div>

      {/* Undo */}
      <button
        type="button"
        tabIndex={-1}
        disabled={!canUndo}
        onClick={onUndo}
        title="Undo last add — ⌘Z"
        className="h-8 rounded-lg border border-ink-600 bg-ink-850 px-2.5 text-xs font-semibold text-ink-400 transition-colors enabled:hover:border-ink-500 enabled:hover:text-ink-100 disabled:opacity-30"
      >
        ↶ Undo
      </button>

      {/* Only meaningful while the microphone is open. */}
      {voiceEnabled && (
        <select
          value={speechLocale}
          onChange={(e) => {
            onSpeechLocale(e.target.value)
            onAfterChange()
          }}
          tabIndex={-1}
          aria-label="Spoken language"
          title="Language you speak (not the card's language)"
          className={`${PILL} border-red-500/30 px-1.5 text-xs font-semibold text-red-300 outline-none`}
        >
          {SPEECH_LOCALES.map((l) => (
            <option key={l.code} value={l.code} className="bg-ink-850 text-ink-200">
              {l.code.slice(0, 2).toUpperCase()}
            </option>
          ))}
        </select>
      )}
    </div>
  )
})
