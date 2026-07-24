import { useEffect, useRef, useState } from 'react'
import { BackupError, parseBackup } from '../lib/backup'
import { readSnapshots } from '../lib/storage'
import type { PersistedState, Snapshot } from '../lib/storage'

export type RestoreMode = 'merge' | 'replace'

interface Props {
  currentTotal: number
  onRestore: (state: PersistedState, mode: RestoreMode) => void
  onClose: () => void
}

function downloadRaw(snapshot: Snapshot): void {
  const stamp = new Date(snapshot.at).toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const blob = new Blob([snapshot.payload], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `pile-snapshot-${stamp}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function when(at: number): string {
  const mins = Math.round((Date.now() - at) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  return new Date(at).toLocaleString()
}

export function RestoreDialog({ currentTotal, onRestore, onClose }: Props) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [mode, setMode] = useState<RestoreMode>('merge')
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setSnapshots(readSnapshots().slice().reverse())
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const apply = (text: string) => {
    try {
      onRestore(parseBackup(text), mode)
      onClose()
    } catch (err) {
      setError(
        `${err instanceof BackupError ? err.message : 'Could not read that backup.'} Use ↓ to save it to a file instead — the data is not lost.`,
      )
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      apply(await file.text())
    } catch {
      setError('Could not read that file.')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Restore a collection"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-900 shadow-2xl shadow-black/60"
      >
        <header className="flex items-center justify-between border-b border-ink-750 px-4 py-3">
          <h2 className="text-sm font-bold text-ink-100">Restore a collection</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded px-1.5 text-ink-500 hover:bg-ink-800 hover:text-ink-100"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <fieldset className="mb-4">
            <legend className="mb-1.5 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
              How to apply it
            </legend>
            <div className="flex flex-col gap-1.5">
              {(
                [
                  ['merge', `Merge into the ${currentTotal} cards here`, 'Keeps both; the higher count wins per card'],
                  ['replace', 'Replace everything here', 'Discards the current list'],
                ] as [RestoreMode, string, string][]
              ).map(([value, label, hint]) => (
                <label
                  key={value}
                  className={`flex cursor-pointer gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                    mode === value ? 'border-flame-500/50 bg-flame-500/8' : 'border-ink-600 hover:border-ink-500'
                  }`}
                >
                  <input
                    type="radio"
                    name="restore-mode"
                    value={value}
                    checked={mode === value}
                    onChange={() => setMode(value)}
                    className="mt-0.5 accent-flame-500"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-ink-100">{label}</span>
                    <span className="block text-[11px] text-ink-400">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <h3 className="mb-1.5 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
            From a backup file
          </h3>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => onFile(e.target.files?.[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mb-4 w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs font-semibold text-ink-200 transition-colors hover:border-ink-500 hover:bg-ink-800"
          >
            Choose a .json backup…
          </button>

          <h3 className="mb-1.5 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
            Automatic snapshots
          </h3>
          {snapshots.length ? (
            <ul className="flex flex-col gap-1">
              {snapshots.map((s) => (
                <li key={`${s.at}-${s.payload.length}`}>
                  <div className="flex items-stretch gap-1">
                    <button
                      type="button"
                      onClick={() => apply(s.payload)}
                      className="flex flex-1 items-baseline gap-2 rounded-lg border border-ink-600 bg-ink-850 px-2.5 py-2 text-left transition-colors hover:border-ink-500 hover:bg-ink-800"
                    >
                      <span className="font-mono text-xs font-bold text-ink-100">{s.totalCards}</span>
                      <span className="text-[11px] text-ink-400">cards · {s.uniqueCards} unique</span>
                      <span className="ml-auto text-[11px] text-ink-500">{when(s.at)}</span>
                      {s.reason === 'rescued' && (
                        <span className="rounded bg-flame-500/20 px-1 text-[10px] font-semibold text-flame-400">
                          rescued
                        </span>
                      )}
                    </button>
                    {/* A snapshot from an incompatible build may not be
                        restorable here, but the bytes must never be trapped. */}
                    <button
                      type="button"
                      onClick={() => downloadRaw(s)}
                      title="Save this snapshot to a file"
                      aria-label={`Save the snapshot from ${when(s.at)} to a file`}
                      className="rounded-lg border border-ink-600 bg-ink-850 px-2 text-xs text-ink-400 transition-colors hover:border-ink-500 hover:bg-ink-800 hover:text-ink-100"
                    >
                      ↓
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-ink-500">
              None yet — one is kept automatically every couple of minutes while you log cards.
            </p>
          )}

          {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
        </div>
      </div>
    </div>
  )
}
