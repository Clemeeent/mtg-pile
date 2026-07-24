import type { CardPrinting } from '../types'

const API = 'https://api.scryfall.com'

/** Scryfall asks for <=10 req/sec; 120ms between requests keeps us well under. */
const MIN_REQUEST_GAP_MS = 120

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotFoundError'
  }
}

export class NetworkError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NetworkError'
  }
}

let queueTail: Promise<unknown> = Promise.resolve()
let lastRequestAt = 0

/**
 * Spaces out when requests are *dispatched*, so bursts of keystrokes can never
 * exceed the rate limit.
 *
 * The queue deliberately chains on dispatch rather than on completion: the set
 * list is ~600KB, and gating on completion parked every card lookup behind that
 * download. On a fast connection it is invisible; on a slow one the preview
 * looks broken for seconds. In-flight requests overlap; only their start times
 * are rationed.
 */
function throttle<T>(run: () => Promise<T>): Promise<T> {
  const slot = queueTail.then(async () => {
    const wait = lastRequestAt + MIN_REQUEST_GAP_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastRequestAt = Date.now()
  })
  // Keep the chain alive even when a link rejects.
  queueTail = slot.catch(() => undefined)
  return slot.then(run)
}

async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  let res: Response
  try {
    res = await throttle(() =>
      fetch(`${API}${path}`, {
        signal,
        headers: { Accept: 'application/json' },
      }),
    )
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new NetworkError('Could not reach Scryfall — check your connection.')
  }

  if (res.status === 404) {
    throw new NotFoundError('No card found for that set and collector number.')
  }
  if (!res.ok) {
    throw new NetworkError(`Scryfall returned ${res.status}.`)
  }
  return res.json()
}

/* -------------------------------------------------------------------------- */
/* Card lookup                                                                */
/* -------------------------------------------------------------------------- */

interface ScryfallImageUris {
  normal?: string
  large?: string
  small?: string
}

interface ScryfallCard {
  id: string
  name: string
  printed_name?: string
  set: string
  set_name: string
  collector_number: string
  rarity: string
  mana_cost?: string
  cmc?: number
  type_line?: string
  color_identity?: string[]
  lang: string
  image_uris?: ScryfallImageUris
  card_faces?: { image_uris?: ScryfallImageUris; mana_cost?: string; printed_name?: string }[]
  prices?: { usd?: string | null; usd_foil?: string | null }
  scryfall_uri: string
}

function toPrinting(card: ScryfallCard): CardPrinting {
  const faces = card.card_faces ?? []
  const imageUrl =
    card.image_uris?.normal ??
    card.image_uris?.large ??
    faces[0]?.image_uris?.normal ??
    faces[0]?.image_uris?.large ??
    null

  // Split / modal cards carry the cost on each face rather than at the top level.
  const manaCost =
    card.mana_cost ||
    faces
      .map((f) => f.mana_cost)
      .filter(Boolean)
      .join(' // ')

  return {
    scryfallId: card.id,
    name: card.name,
    printedName: card.printed_name ?? faces[0]?.printed_name ?? null,
    setCode: card.set.toUpperCase(),
    setName: card.set_name,
    collectorNumber: card.collector_number,
    rarity: card.rarity,
    manaCost,
    cmc: card.cmc ?? 0,
    typeLine: card.type_line ?? '',
    colorIdentity: card.color_identity ?? [],
    imageUrl,
    lang: card.lang,
    priceUsd: card.prices?.usd ?? null,
    scryfallUri: card.scryfall_uri,
  }
}

const cardCache = new Map<string, CardPrinting>()

export interface LookupResult {
  card: CardPrinting
  /** True when the requested language had no printing and English was used. */
  languageFellBack: boolean
}

/**
 * Resolves one printing. Collector numbers stay strings throughout — "12a",
 * "S1" and "348★" are all valid and must not be coerced to Number.
 */
export async function lookupCard(
  setCode: string,
  collectorNumber: string,
  language: string,
  signal?: AbortSignal,
): Promise<LookupResult> {
  const set = setCode.trim().toLowerCase()
  const number = collectorNumber.trim()
  const lang = language.toLowerCase()
  const cacheKey = `${set}/${number}/${lang}`

  const cached = cardCache.get(cacheKey)
  if (cached) return { card: cached, languageFellBack: cached.lang !== lang }

  // Some sets store "1" where the card is printed "001"; try the typed form
  // first, then the de-padded one before declaring a 404.
  const depadded = number.replace(/^0+(?=[^\s])/, '')
  const variants = depadded && depadded !== number ? [number, depadded] : [number]

  let lastError: unknown
  for (const variant of variants) {
    try {
      const result = await fetchPrinting(set, variant, lang, signal)
      cardCache.set(cacheKey, result.card)
      return result
    } catch (err) {
      if (!(err instanceof NotFoundError)) throw err
      lastError = err
    }
  }
  throw lastError
}

async function fetchPrinting(
  set: string,
  number: string,
  lang: string,
  signal?: AbortSignal,
): Promise<LookupResult> {
  const base = `/cards/${encodeURIComponent(set)}/${encodeURIComponent(number)}`

  if (lang === 'en') {
    return { card: toPrinting((await getJson(base, signal)) as ScryfallCard), languageFellBack: false }
  }

  try {
    return {
      card: toPrinting((await getJson(`${base}/${lang}`, signal)) as ScryfallCard),
      languageFellBack: false,
    }
  } catch (err) {
    if (!(err instanceof NotFoundError)) throw err
    // The printing exists but not in this language — fall back to English and
    // say so, rather than making the user think they typo'd the number.
    return { card: toPrinting((await getJson(base, signal)) as ScryfallCard), languageFellBack: true }
  }
}

/* -------------------------------------------------------------------------- */
/* Set list (for icons + set names)                                           */
/* -------------------------------------------------------------------------- */

export interface SetInfo {
  code: string
  name: string
  iconSvgUri: string
  releasedAt: string | null
}

const SETS_CACHE_KEY = 'mtg-collec:sets:v1'
const SETS_TTL_MS = 1000 * 60 * 60 * 24 * 7

interface CachedSets {
  fetchedAt: number
  sets: SetInfo[]
}

let setsPromise: Promise<Map<string, SetInfo>> | null = null

/**
 * One request gives icons and names for every set, which is far cheaper than
 * hitting /sets/{code} per preview. Cached in localStorage for a week.
 */
export function loadSets(): Promise<Map<string, SetInfo>> {
  if (setsPromise) return setsPromise

  setsPromise = (async () => {
    try {
      const raw = localStorage.getItem(SETS_CACHE_KEY)
      if (raw) {
        const cached = JSON.parse(raw) as CachedSets
        if (Date.now() - cached.fetchedAt < SETS_TTL_MS) {
          return indexSets(cached.sets)
        }
      }
    } catch {
      // Corrupt cache is not worth failing over; just refetch.
    }

    try {
      const body = (await getJson('/sets')) as {
        data: { code: string; name: string; icon_svg_uri: string; released_at?: string }[]
      }
      const sets: SetInfo[] = body.data.map((s) => ({
        code: s.code.toLowerCase(),
        name: s.name,
        iconSvgUri: s.icon_svg_uri,
        releasedAt: s.released_at ?? null,
      }))
      try {
        localStorage.setItem(
          SETS_CACHE_KEY,
          JSON.stringify({ fetchedAt: Date.now(), sets } satisfies CachedSets),
        )
      } catch {
        // Storage full or blocked — the in-memory map still works this session.
      }
      return indexSets(sets)
    } catch {
      // Set metadata is decoration; never let it break the entry loop.
      return new Map<string, SetInfo>()
    }
  })()

  return setsPromise
}

function indexSets(sets: SetInfo[]): Map<string, SetInfo> {
  return new Map(sets.map((s) => [s.code.toLowerCase(), s]))
}
