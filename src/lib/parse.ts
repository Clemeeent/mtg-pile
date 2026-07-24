export interface ParsedEntry {
  setCode: string
  collectorNumber: string
}

/** Anything with `.has()` — the app passes the loaded set map straight in. */
export interface SetCodeLookup {
  has(code: string): boolean
}

/**
 * Collector numbers are strings, never numbers: "348", "12a", "S1", "348★",
 * "A-123" are all real. Nothing here coerces or strips characters.
 */
const SEPARATED = /^([A-Za-z0-9]{2,6})[\s/]+(.+)$/
const LETTERS_THEN_DIGITS = /^([A-Za-z]{2,6}?)(\d.*)$/

/**
 * When a set is locked the whole input is the collector number. Otherwise the
 * set code comes off the front, with or without a separator — "LTC 348",
 * "ltc/348" and "ltc348" are all the same entry.
 */
export function parseEntryInput(
  raw: string,
  lockedSet: string | null,
  knownSets?: SetCodeLookup,
): ParsedEntry | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // An explicit separator is unambiguous, so it wins even while a set is
  // locked — that is how "dmu 6" overrides the lock for a single card.
  const separated = SEPARATED.exec(trimmed)
  if (separated) {
    const number = separated[2].trim()
    return number ? { setCode: separated[1], collectorNumber: number } : null
  }

  if (lockedSet) {
    const set = lockedSet.trim()
    return set ? { setCode: set, collectorNumber: trimmed } : null
  }

  return splitRunTogether(trimmed, knownSets)
}

/**
 * "ltc348" -> LTC / 348. Real set codes contain digits ("mh2", "10e", "2xm"),
 * so a purely positional split is ambiguous; matching against the real set list
 * longest-first resolves it — "mh2348" is MH2/348, not MH/2348.
 */
function splitRunTogether(input: string, knownSets?: SetCodeLookup): ParsedEntry | null {
  if (knownSets) {
    for (let len = Math.min(6, input.length - 1); len >= 2; len--) {
      const candidate = input.slice(0, len)
      if (knownSets.has(candidate.toLowerCase())) {
        return { setCode: candidate, collectorNumber: input.slice(len) }
      }
    }
  }

  // Fallback for the moment before the set list arrives, and for sets it does
  // not know: letters, then the first digit onwards.
  const match = LETTERS_THEN_DIGITS.exec(input)
  return match ? { setCode: match[1], collectorNumber: match[2] } : null
}

export function normalizeSetCode(raw: string): string {
  return raw.trim().replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6)
}
