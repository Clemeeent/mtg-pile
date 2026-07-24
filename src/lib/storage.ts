import type { CollectionEntry, StickyAttributes } from '../types'
import { CONDITIONS, LANGUAGES } from '../types'

const KEY = 'mtg-collec:state:v1'
const SNAPSHOT_KEY = 'mtg-collec:snapshots:v1'

/** Rolling automatic backups, kept so a bad build can never be a dead end. */
const MAX_SNAPSHOTS = 12
const SNAPSHOT_INTERVAL_MS = 2 * 60 * 1000

export interface PersistedState {
  entries: CollectionEntry[]
  sticky: StickyAttributes
  setCode: string
  setLocked: boolean
  /**
   * The spoken language for voice entry. The voice *mode* itself is
   * deliberately not persisted — a reload should never open the microphone.
   */
  speechLocale: string
  collectionCollapsed: boolean
}

export const DEFAULT_STATE: PersistedState = {
  entries: [],
  sticky: { foil: false, condition: 'NM', language: 'en' },
  setCode: '',
  setLocked: false,
  speechLocale: '',
  collectionCollapsed: false,
}

export interface Snapshot {
  at: number
  totalCards: number
  uniqueCards: number
  /** Why it was taken — "auto", or a rescue before a lossy load. */
  reason: 'auto' | 'rescued'
  payload: string
}

export interface LoadResult {
  state: PersistedState
  /**
   * Entries present in storage that this build could not read. Non-zero means
   * a schema mismatch, and the raw payload has been rescued into a snapshot.
   */
  droppedEntries: number
  /** Set when storage held something this build could not parse at all. */
  unreadable: boolean
}

/* -------------------------------------------------------------------------- */
/* Load                                                                       */
/* -------------------------------------------------------------------------- */

export function loadState(): LoadResult {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return { state: DEFAULT_STATE, droppedEntries: 0, unreadable: false }
  }
  if (!raw) return { state: DEFAULT_STATE, droppedEntries: 0, unreadable: false }

  let parsed: Partial<PersistedState>
  try {
    parsed = JSON.parse(raw) as Partial<PersistedState>
  } catch {
    // Unreadable, but NOT empty — rescue the bytes before anything overwrites
    // them, and refuse to report a clean empty state.
    rescue(raw)
    return { state: DEFAULT_STATE, droppedEntries: 0, unreadable: true }
  }

  const rawCount = Array.isArray(parsed.entries) ? parsed.entries.length : 0
  const entries = sanitizeEntries(parsed.entries)
  const droppedEntries = rawCount - entries.length

  // A build that cannot read rows it used to write is the one case where
  // saving would destroy data. Keep the original bytes first.
  if (droppedEntries > 0) rescue(raw)

  return {
    state: {
      entries,
      sticky: sanitizeSticky(parsed.sticky),
      setCode: typeof parsed.setCode === 'string' ? parsed.setCode : '',
      setLocked: parsed.setLocked === true,
      speechLocale: typeof parsed.speechLocale === 'string' ? parsed.speechLocale : '',
      collectionCollapsed: parsed.collectionCollapsed === true,
    },
    droppedEntries,
    unreadable: false,
  }
}

/* -------------------------------------------------------------------------- */
/* Save                                                                       */
/* -------------------------------------------------------------------------- */

export interface SaveResult {
  ok: boolean
  error?: string
}

let lastWritten: string | null = null
let lastSnapshotAt = 0

/**
 * Failures are reported rather than swallowed: silently not saving is the
 * worst outcome for a tool whose whole job is to not lose the pile.
 */
export function saveState(state: PersistedState): SaveResult {
  let serialized: string
  try {
    serialized = JSON.stringify(state)
  } catch {
    return { ok: false, error: 'Could not serialize the collection.' }
  }

  if (serialized === lastWritten) return { ok: true }

  try {
    localStorage.setItem(KEY, serialized)
    lastWritten = serialized
  } catch (err) {
    const quota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    // Snapshots are the only expendable thing here — drop them and retry once.
    if (quota) {
      try {
        localStorage.removeItem(SNAPSHOT_KEY)
        localStorage.setItem(KEY, serialized)
        lastWritten = serialized
        return { ok: true }
      } catch {
        /* fall through to the reported failure */
      }
    }
    return {
      ok: false,
      error: quota
        ? 'Storage is full — the collection is NOT being saved. Export a backup now.'
        : 'Could not save to this browser — the collection is NOT being saved. Export a backup now.',
    }
  }

  maybeSnapshot(state, serialized)
  return { ok: true }
}

/* -------------------------------------------------------------------------- */
/* Snapshots                                                                  */
/* -------------------------------------------------------------------------- */

export function readSnapshots(): Snapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY)
    if (!raw) return []
    const list = JSON.parse(raw) as Snapshot[]
    return Array.isArray(list) ? list.filter((s) => s && typeof s.payload === 'string') : []
  } catch {
    return []
  }
}

function writeSnapshots(list: Snapshot[]): void {
  // Never let snapshot bookkeeping break the real save; shed oldest on quota.
  for (let attempt = list.length; attempt > 0; attempt--) {
    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(list.slice(-attempt)))
      return
    } catch {
      /* try again with fewer */
    }
  }
  try {
    localStorage.removeItem(SNAPSHOT_KEY)
  } catch {
    /* nothing further we can do */
  }
}

/**
 * Force a snapshot regardless of cadence. Called as the page goes away, so the
 * final state of a session is always captured even if the last automatic one
 * is minutes old.
 */
export function snapshotNow(state: PersistedState): void {
  try {
    writeSnapshot(state, JSON.stringify(state))
  } catch {
    /* never let this break teardown */
  }
}

function maybeSnapshot(state: PersistedState, serialized: string): void {
  const now = Date.now()
  const existing = readSnapshots()
  if (existing.length && now - lastSnapshotAt < SNAPSHOT_INTERVAL_MS) return
  writeSnapshot(state, serialized)
}

function writeSnapshot(state: PersistedState, serialized: string): void {
  const now = Date.now()
  const existing = readSnapshots()
  // Nothing to protect yet.
  if (!state.entries.length) return

  lastSnapshotAt = now
  const totalCards = state.entries.reduce((sum, e) => sum + e.quantity, 0)
  if (existing.at(-1)?.payload === serialized) return

  writeSnapshots(
    [
      ...existing,
      {
        at: now,
        totalCards,
        uniqueCards: state.entries.length,
        reason: 'auto' as const,
        payload: serialized,
      },
    ].slice(-MAX_SNAPSHOTS),
  )
}

/** Preserve bytes this build could not fully read, before anything overwrites them. */
function rescue(raw: string): void {
  const existing = readSnapshots()
  if (existing.some((s) => s.payload === raw)) return
  let totalCards = 0
  let uniqueCards = 0
  try {
    const entries = (JSON.parse(raw) as Partial<PersistedState>).entries
    if (Array.isArray(entries)) {
      uniqueCards = entries.length
      totalCards = entries.reduce((sum, e) => sum + (Number(e?.quantity) || 0), 0)
    }
  } catch {
    /* unparseable — keep the bytes anyway */
  }
  writeSnapshots(
    [...existing, { at: Date.now(), totalCards, uniqueCards, reason: 'rescued' as const, payload: raw }].slice(
      -MAX_SNAPSHOTS,
    ),
  )
}

/* -------------------------------------------------------------------------- */
/* Sanitizing                                                                 */
/* -------------------------------------------------------------------------- */

function sanitizeEntries(entries: unknown): CollectionEntry[] {
  if (!Array.isArray(entries)) return []
  return entries.filter(
    (e): e is CollectionEntry =>
      !!e &&
      typeof e === 'object' &&
      typeof (e as CollectionEntry).id === 'string' &&
      typeof (e as CollectionEntry).quantity === 'number' &&
      !!(e as CollectionEntry).card &&
      typeof (e as CollectionEntry).card.collectorNumber === 'string',
  )
}

function sanitizeSticky(sticky: unknown): StickyAttributes {
  const s = (sticky ?? {}) as Partial<StickyAttributes>
  return {
    foil: s.foil === true,
    condition: CONDITIONS.includes(s.condition as never) ? s.condition! : 'NM',
    language: LANGUAGES.some((l) => l.code === s.language) ? s.language! : 'en',
  }
}
