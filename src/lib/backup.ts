import type { PersistedState } from './storage'
import { DEFAULT_STATE } from './storage'
import type { CollectionEntry } from '../types'

const FORMAT = 'pile-backup'
const FORMAT_VERSION = 1

interface BackupFile {
  format: typeof FORMAT
  formatVersion: number
  exportedAt: string
  totalCards: number
  uniqueCards: number
  state: PersistedState
}

export function toBackupJson(state: PersistedState): string {
  const body: BackupFile = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    totalCards: state.entries.reduce((sum, e) => sum + e.quantity, 0),
    uniqueCards: state.entries.length,
    state,
  }
  return JSON.stringify(body, null, 2)
}

export function downloadBackup(state: PersistedState): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const blob = new Blob([toBackupJson(state)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `pile-backup-${stamp}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export class BackupError extends Error {}

/**
 * Accepts a backup file or a bare persisted-state blob (which is what the
 * automatic snapshots hold), so one code path can restore either.
 */
export function parseBackup(text: string): PersistedState {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new BackupError('That file is not valid JSON.')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new BackupError('That file does not contain a collection.')
  }

  const candidate =
    (parsed as BackupFile).format === FORMAT
      ? (parsed as BackupFile).state
      : (parsed as PersistedState)

  if (!candidate || !Array.isArray(candidate.entries)) {
    throw new BackupError('That file does not contain a collection.')
  }

  const entries = candidate.entries.filter(isEntry)
  if (!entries.length) {
    throw new BackupError('That backup has no readable cards in it.')
  }

  return {
    ...DEFAULT_STATE,
    ...candidate,
    entries,
    sticky: { ...DEFAULT_STATE.sticky, ...(candidate.sticky ?? {}) },
  }
}

function isEntry(e: unknown): e is CollectionEntry {
  const entry = e as CollectionEntry
  return (
    !!entry &&
    typeof entry === 'object' &&
    typeof entry.id === 'string' &&
    typeof entry.quantity === 'number' &&
    !!entry.card &&
    typeof entry.card.collectorNumber === 'string'
  )
}

/**
 * Merges a backup into the current collection instead of replacing it, so
 * restoring never costs you rows added since the backup was taken.
 */
export function mergeEntries(
  current: CollectionEntry[],
  incoming: CollectionEntry[],
  keyOf: (e: CollectionEntry) => string,
): CollectionEntry[] {
  const byKey = new Map(current.map((e) => [keyOf(e), e]))
  for (const entry of incoming) {
    const key = keyOf(entry)
    const existing = byKey.get(key)
    // The higher count wins: re-importing the same backup is then a no-op
    // rather than silently doubling every row.
    if (!existing) byKey.set(key, entry)
    else if (entry.quantity > existing.quantity) {
      byKey.set(key, { ...existing, quantity: entry.quantity })
    }
  }
  return [...byKey.values()].sort((a, b) => b.addedAt - a.addedAt)
}
