const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

const MOD = IS_MAC ? '⌘' : 'Ctrl'
const ALT = IS_MAC ? '⌥' : 'Alt'

const SHORTCUTS: [string, string][] = [
  ['Enter', 'Add previewed card'],
  ['⇧Enter', 'Add counter quantity'],
  ['↑ ↓', 'Counter up / down'],
  ['F', 'Foil (empty input)'],
  [`${MOD}Z`, 'Undo last add'],
  ['Esc', 'Clear input'],
  [`${ALT}F`, 'Foil (anywhere)'],
  [`${ALT}C`, 'Cycle condition'],
  [`${ALT}G`, 'Toggle EN / FR'],
  [`${ALT}L`, 'Lock / unlock set'],
  [`${ALT}S`, 'Edit set code'],
  [`${ALT}V`, 'Voice entry'],
  [`${ALT}K`, 'Collapse collection'],
]

/**
 * Sits in the bottom corner of the entry area. It recedes by being small and
 * cool-toned rather than by being faint — a blanket opacity here dropped the
 * legend to roughly 1.4:1, well under AA.
 */
export function ShortcutList({ className = '' }: { className?: string }) {
  return (
    <dl
      className={`grid grid-cols-[auto_auto] gap-x-2 gap-y-[3px] text-[11px] ${className}`}
    >
      {SHORTCUTS.map(([key, description]) => (
        <div key={key} className="contents">
          <dt className="justify-self-end font-mono font-semibold text-ink-300">{key}</dt>
          <dd className="text-ink-500">{description}</dd>
        </div>
      ))}
    </dl>
  )
}
