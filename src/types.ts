export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG'] as const
export type Condition = (typeof CONDITIONS)[number]

export const CONDITION_LABELS: Record<Condition, string> = {
  NM: 'Near Mint',
  LP: 'Lightly Played',
  MP: 'Moderately Played',
  HP: 'Heavily Played',
  DMG: 'Damaged',
}

export const LANGUAGES = [
  { code: 'en', label: 'English', moxfield: 'English' },
  { code: 'fr', label: 'Français', moxfield: 'French' },
  { code: 'de', label: 'Deutsch', moxfield: 'German' },
  { code: 'es', label: 'Español', moxfield: 'Spanish' },
  { code: 'it', label: 'Italiano', moxfield: 'Italian' },
  { code: 'pt', label: 'Português', moxfield: 'Portuguese' },
  { code: 'ja', label: '日本語', moxfield: 'Japanese' },
  { code: 'ko', label: '한국어', moxfield: 'Korean' },
  { code: 'ru', label: 'Русский', moxfield: 'Russian' },
  { code: 'zhs', label: '简体中文', moxfield: 'Chinese Simplified' },
  { code: 'zht', label: '繁體中文', moxfield: 'Chinese Traditional' },
] as const

export type LanguageCode = (typeof LANGUAGES)[number]['code']

export function languageInfo(code: string) {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]
}

/**
 * A resolved Scryfall printing, trimmed to what this app needs.
 * Extra descriptive fields (rarity, cmc, colors, typeLine, priceUsd) are not
 * displayed everywhere today, but they are what future sort/filter controls
 * will key off — so they are captured at add time rather than re-fetched later.
 */
export interface CardPrinting {
  scryfallId: string
  /** Always the English name — this is what Moxfield matches on. */
  name: string
  /** Localized name, when a non-English printing was resolved. */
  printedName: string | null
  setCode: string
  setName: string
  collectorNumber: string
  rarity: string
  manaCost: string
  cmc: number
  typeLine: string
  colorIdentity: string[]
  imageUrl: string | null
  /** The language actually returned, which may differ from the one requested. */
  lang: string
  priceUsd: string | null
  scryfallUri: string
}

export interface CollectionEntry {
  id: string
  quantity: number
  foil: boolean
  condition: Condition
  /** Language as requested by the user — the export uses this, not card.lang. */
  language: LanguageCode
  /** When this row was first created; the default sort key. */
  addedAt: number
  /** Bumped on every quantity change, so "recently touched" is sortable. */
  updatedAt: number
  card: CardPrinting
}

export interface StickyAttributes {
  foil: boolean
  condition: Condition
  language: LanguageCode
}

/** Identity used for duplicate detection and for merging on add. */
export function entryKey(
  setCode: string,
  collectorNumber: string,
  foil: boolean,
  condition: Condition,
  language: string,
): string {
  return [
    setCode.toLowerCase(),
    collectorNumber.toLowerCase(),
    foil ? 'foil' : 'nonfoil',
    condition,
    language.toLowerCase(),
  ].join('|')
}

export function entryKeyOf(entry: CollectionEntry): string {
  return entryKey(
    entry.card.setCode,
    entry.card.collectorNumber,
    entry.foil,
    entry.condition,
    entry.language,
  )
}
