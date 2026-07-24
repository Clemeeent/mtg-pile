export interface ParsedEntry {
  setCode: string
  collectorNumber: string
}

/**
 * Collector numbers are strings, never numbers: "348", "12a", "S1", "348★",
 * "A-123" are all real. Nothing here coerces or strips characters.
 */
const COMBINED = /^([A-Za-z0-9]{2,6})[\s/]+(.+)$/

/**
 * When a set is locked the whole input is the collector number. When it is not,
 * the user can type "LTC 348" (or "ltc/348") in one go.
 */
export function parseEntryInput(raw: string, lockedSet: string | null): ParsedEntry | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (lockedSet) {
    const set = lockedSet.trim()
    return set ? { setCode: set, collectorNumber: trimmed } : null
  }

  const match = COMBINED.exec(trimmed)
  if (!match) return null
  const [, setCode, collectorNumber] = match
  const number = collectorNumber.trim()
  return number ? { setCode, collectorNumber: number } : null
}

export function normalizeSetCode(raw: string): string {
  return raw.trim().replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6)
}
