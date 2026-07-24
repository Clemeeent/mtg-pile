import { useEffect, useRef, useState } from 'react'
import { CollectionTable } from './CollectionTable'
import type { SetInfo } from '../lib/scryfall'
import type { CollectionEntry } from '../types'

interface Props {
  entries: CollectionEntry[]
  sets: Map<string, SetInfo>
  totalCards: number
  flashId: string | null
  collapsed: boolean
  copyState: 'idle' | 'done' | 'failed'
  onToggleCollapsed: () => void
  onSetQuantity: (id: string, quantity: number) => void
  onRemove: (id: string) => void
  onDownloadCsv: () => void
  onCopyText: () => void
  onClearAll: () => void
  onBackup: () => void
  onOpenRestore: () => void
}

export function CollectionPanel({
  entries,
  sets,
  totalCards,
  flashId,
  collapsed,
  copyState,
  onToggleCollapsed,
  onSetQuantity,
  onRemove,
  onDownloadCsv,
  onCopyText,
  onClearAll,
  onBackup,
  onOpenRestore,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  if (collapsed) {
    return (
      <aside className="flex w-11 shrink-0 flex-col items-center gap-3 border-l border-ink-750 bg-ink-900 py-3">
        <button
          type="button"
          tabIndex={-1}
          onClick={onToggleCollapsed}
          title="Show collection (⌥K)"
          aria-label="Show collection"
          className="rounded px-1.5 py-1 text-ink-500 transition-colors hover:bg-ink-800 hover:text-ink-100"
        >
          ‹
        </button>
        <span className="font-mono text-xs font-bold text-ink-200">{totalCards}</span>
        <span
          className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase"
          style={{ writingMode: 'vertical-rl' }}
        >
          Collection
        </span>
      </aside>
    )
  }

  const empty = entries.length === 0

  return (
    <aside className="flex w-[360px] shrink-0 flex-col border-l border-ink-750 bg-ink-900 xl:w-[420px]">
      <header className="flex shrink-0 items-center gap-2 px-3 py-2.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={onToggleCollapsed}
          title="Collapse collection (⌥K)"
          aria-label="Collapse collection"
          className="rounded px-1 text-ink-500 transition-colors hover:bg-ink-800 hover:text-ink-100"
        >
          ›
        </button>

        <h2 className="text-sm font-bold text-ink-100">Collection</h2>
        <span className="min-w-0 flex-1 truncate text-[11px] text-ink-500">
          <span className="font-mono font-semibold text-ink-300">{totalCards}</span> cards ·{' '}
          <span className="font-mono font-semibold text-ink-400">{entries.length}</span> unique
        </span>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            className="rounded-lg border border-ink-600 bg-ink-800 px-2.5 py-1 text-xs font-semibold text-ink-200 transition-colors enabled:hover:border-ink-500 enabled:hover:bg-ink-700 disabled:opacity-30"
          >
            Export ▾
          </button>

          {menuOpen && (
            <div className="absolute top-full right-0 z-20 mt-1 w-52 overflow-hidden rounded-lg border border-ink-600 bg-ink-800 shadow-xl shadow-black/50">
              <MenuItem
                label="Download CSV"
                disabled={empty}
                hint="Moxfield importer columns"
                onClick={() => {
                  onDownloadCsv()
                  setMenuOpen(false)
                }}
              />
              <MenuItem
                label={
                  copyState === 'done'
                    ? 'Copied ✓'
                    : copyState === 'failed'
                      ? 'Copy failed'
                      : 'Copy for Moxfield'
                }
                hint="1 Card Name (LTC) 348 *F*"
                disabled={empty}
                onClick={onCopyText}
              />
              <div className="border-t border-ink-600">
                <MenuItem
                  label="Back up to file"
                  hint="Full .json — survives clearing your browser"
                  disabled={empty}
                  onClick={() => {
                    onBackup()
                    setMenuOpen(false)
                  }}
                />
                <MenuItem
                  label="Restore…"
                  hint="From a backup file or an automatic snapshot"
                  onClick={() => {
                    onOpenRestore()
                    setMenuOpen(false)
                  }}
                />
              </div>
              <div className="border-t border-ink-600">
                <MenuItem
                  label="Clear all"
                  hint={`Deletes all ${entries.length} rows`}
                  danger
                  disabled={empty}
                  onClick={() => {
                    onClearAll()
                    setMenuOpen(false)
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </header>

      <CollectionTable
        entries={entries}
        sets={sets}
        flashId={flashId}
        onSetQuantity={onSetQuantity}
        onRemove={onRemove}
      />
    </aside>
  )
}

function MenuItem({
  label,
  hint,
  danger,
  disabled,
  onClick,
}: {
  label: string
  hint: string
  danger?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      onClick={onClick}
      className={`block w-full px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
        danger ? 'enabled:hover:bg-red-950/70' : 'enabled:hover:bg-ink-750'
      }`}
    >
      <span className={`block text-xs font-semibold ${danger ? 'text-red-400' : 'text-ink-100'}`}>
        {label}
      </span>
      <span className="block text-[10px] text-ink-400">{hint}</span>
    </button>
  )
}
