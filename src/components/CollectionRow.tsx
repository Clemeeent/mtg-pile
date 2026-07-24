import { memo, useEffect, useState } from 'react'
import type { CollectionEntry } from '../types'
import type { SetInfo } from '../lib/scryfall'

interface Props {
  entry: CollectionEntry
  setInfo: SetInfo | null
  flash: boolean
  onSetQuantity: (id: string, quantity: number) => void
  onRemove: (id: string) => void
}

export const CollectionRow = memo(function CollectionRow({
  entry,
  setInfo,
  flash,
  onSetQuantity,
  onRemove,
}: Props) {
  // Local draft so the field can be emptied mid-edit without deleting the row.
  const [draft, setDraft] = useState(String(entry.quantity))
  useEffect(() => setDraft(String(entry.quantity)), [entry.quantity])

  const commit = () => {
    const next = parseInt(draft, 10)
    if (Number.isNaN(next) || next < 1) {
      setDraft(String(entry.quantity))
      return
    }
    if (next !== entry.quantity) onSetQuantity(entry.id, next)
  }

  return (
    <tr className={`group border-b border-ink-750 hover:bg-ink-850 ${flash ? 'row-flash' : ''}`}>
      <td className="py-1 pl-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
            if (e.key === 'Escape') {
              setDraft(String(entry.quantity))
              e.currentTarget.blur()
            }
          }}
          tabIndex={-1}
          inputMode="numeric"
          aria-label={`Quantity of ${entry.card.name}`}
          className="w-9 rounded border border-transparent bg-transparent px-0.5 py-0.5 text-center font-mono text-sm font-bold text-ink-100 outline-none hover:border-ink-600 focus:border-flame-500/60 focus:bg-ink-800"
        />
      </td>

      <td className="max-w-0 py-1 pr-1.5">
        <div className="flex items-center gap-1.5">
          <a
            href={entry.card.scryfallUri}
            target="_blank"
            rel="noreferrer"
            tabIndex={-1}
            title={entry.card.name}
            className="truncate text-sm text-ink-100 hover:text-flame-400 hover:underline"
          >
            {entry.card.name}
          </a>
          {entry.foil && (
            <span
              title="Foil"
              className="shrink-0 rounded bg-gradient-to-r from-[#7dd3fc] via-[#f0abfc] to-[#fde68a] px-1 text-[10px] font-bold text-ink-950"
            >
              F
            </span>
          )}
        </div>
      </td>

      <td className="py-1 pr-1.5 whitespace-nowrap">
        <span className="inline-flex items-center gap-1" title={entry.card.setName}>
          {setInfo?.iconSvgUri && (
            <img src={setInfo.iconSvgUri} alt="" className="h-3 w-3 opacity-85 invert" loading="lazy" />
          )}
          <span className="font-mono text-xs font-semibold text-ink-300">{entry.card.setCode}</span>
        </span>
      </td>

      <td className="truncate py-1 pr-1.5 font-mono text-xs text-ink-400">
        {entry.card.collectorNumber}
      </td>

      {/* Condition and language share a cell so the card name keeps the room. */}
      <td className="py-1 pr-1.5 font-mono text-[11px] whitespace-nowrap text-ink-500">
        {entry.condition}
        <span className="text-ink-500"> · </span>
        <span className="uppercase">{entry.language}</span>
      </td>

      <td className="py-1 pr-1 text-right">
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onRemove(entry.id)}
          aria-label={`Remove ${entry.card.name}`}
          title="Remove row"
          className="rounded px-1.5 py-0.5 text-xs text-ink-500 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-950 hover:text-red-400 focus:opacity-100"
        >
          ✕
        </button>
      </td>
    </tr>
  )
})
