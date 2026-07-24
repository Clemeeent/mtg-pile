import type { CollectionEntry, StickyAttributes } from '../types'
import { CONDITIONS, LANGUAGES } from '../types'

const KEY = 'mtg-collec:state:v1'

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

export function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULT_STATE
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return {
      entries: sanitizeEntries(parsed.entries),
      sticky: sanitizeSticky(parsed.sticky),
      setCode: typeof parsed.setCode === 'string' ? parsed.setCode : '',
      setLocked: parsed.setLocked === true,
      speechLocale: typeof parsed.speechLocale === 'string' ? parsed.speechLocale : '',
      collectionCollapsed: parsed.collectionCollapsed === true,
    }
  } catch {
    return DEFAULT_STATE
  }
}

export function saveState(state: PersistedState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Quota or private-mode failures must never interrupt cataloguing.
  }
}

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
