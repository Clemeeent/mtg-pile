import type { CollectionEntry } from '../types'
import type { SetInfo } from '../lib/scryfall'
import { CollectionRow } from './CollectionRow'

interface Props {
  /**
   * Already in display order. Sort/filter controls will live in the panel
   * header and hand this a derived list — the table stays presentational.
   */
  entries: CollectionEntry[]
  sets: Map<string, SetInfo>
  flashId: string | null
  onSetQuantity: (id: string, quantity: number) => void
  onRemove: (id: string) => void
}

const HEADERS = ['Qty', 'Card', 'Set', 'No.', 'Cond', ''] as const

export function CollectionTable({ entries, sets, flashId, onSetQuantity, onRemove }: Props) {
  if (!entries.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-6 pb-16 text-center">
        <p className="text-sm text-ink-500">No cards logged yet</p>
        <p className="text-xs leading-relaxed text-ink-500">
          Lock a set code, type a collector number, hit Enter.
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col className="w-10" />
          <col />
          <col className="w-[52px]" />
          <col className="w-11" />
          <col className="w-14" />
          <col className="w-7" />
        </colgroup>
        <thead className="sticky top-0 z-10 bg-ink-900">
          <tr className="border-b border-ink-750">
            {HEADERS.map((header, i) => (
              <th
                key={header || i}
                scope="col"
                className="py-1.5 pr-1.5 text-left text-[10px] font-semibold tracking-wider text-ink-500 uppercase first:pl-3"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <CollectionRow
              key={entry.id}
              entry={entry}
              setInfo={sets.get(entry.card.setCode.toLowerCase()) ?? null}
              flash={entry.id === flashId}
              onSetQuantity={onSetQuantity}
              onRemove={onRemove}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}
