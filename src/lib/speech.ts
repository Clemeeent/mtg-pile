/**
 * Turning speech into a collector number.
 *
 * Speech-to-text gives wildly varied renderings of the same spoken entry:
 * "LTC 348", "ltc three forty eight", "l t c 348", "trois cent quarante-huit".
 * Everything here exists to collapse those into { setCode, collectorNumber }.
 */

import type { LanguageCode } from '../types'

/* -------------------------------------------------------------------------- */
/* Speech locales                                                             */
/* -------------------------------------------------------------------------- */

export const SPEECH_LOCALES: { code: string; label: string }[] = [
  { code: 'en-US', label: 'English' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'es-ES', label: 'Español' },
  { code: 'it-IT', label: 'Italiano' },
]

/** Speech locale suggested by the browser, falling back to English. */
export function defaultSpeechLocale(): string {
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'en-US'
  const match = SPEECH_LOCALES.find((l) => l.code.slice(0, 2) === nav.slice(0, 2))
  return match?.code ?? 'en-US'
}

/* -------------------------------------------------------------------------- */
/* Vocabulary                                                                 */
/* -------------------------------------------------------------------------- */

const UNITS: Record<string, number> = {
  // English — "oh" and "o" are how people read a zero inside a number.
  zero: 0, oh: 0, o: 0, nought: 0,
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9,
  // French
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5,
  sept: 7, huit: 8, neuf: 9,
  // German / Spanish / Italian units seen most often
  eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, null: 0,
  uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, cero: 0,
  due: 2, tre: 3, quattro: 4, sei: 6, otto: 8, nove: 9,
}

const TEENS: Record<string, number> = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  // French
  dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
}

const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // French — 70/80/90 are compounds and are handled separately.
  vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
}

const SCALES: Record<string, number> = {
  hundred: 100, hundreds: 100, thousand: 1000,
  cent: 100, cents: 100, mille: 1000,
}

/** How STT usually spells out individual letters. */
const LETTER_NAMES: Record<string, string> = {
  ay: 'a', ae: 'a', bee: 'b', be: 'b', cee: 'c', see: 'c', sea: 'c', dee: 'd', de: 'd',
  ee: 'e', ef: 'f', eff: 'f', gee: 'g', aitch: 'h', haitch: 'h', eye: 'i', ai: 'i',
  jay: 'j', kay: 'k', el: 'l', ell: 'l', em: 'm', en: 'n', pee: 'p', pea: 'p',
  cue: 'q', queue: 'q', ar: 'r', are: 'r', ess: 's', es: 's', tee: 't', tea: 't',
  vee: 'v', ex: 'x', why: 'y', wye: 'y', zee: 'z', zed: 'z',
}

/** Words to drop entirely before parsing. */
// "a" is deliberately absent: it is a real collector-number suffix ("12a").
const FILLER = new Set([
  'set', 'number', 'card', 'the', 'in', 'from', 'of', 'is', 'add', 'and',
  'numero', 'numéro', 'carte', 'la', 'le', 'les', 'de', 'du', 'dans', 'et',
])

const STAR_WORDS = new Set(['star', 'stars', 'asterisk', 'étoile', 'etoile', 'estrella', 'stern'])

export const UNDO_WORDS = new Set([
  'undo', 'annuler', 'annule', 'oops', 'scratch', 'rückgängig', 'deshacer',
])

/* -------------------------------------------------------------------------- */
/* Tokenizing                                                                 */
/* -------------------------------------------------------------------------- */

function tokenize(transcript: string): string[] {
  return transcript
    .toLowerCase()
    .normalize('NFC')
    // Hyphens join French compounds ("quarante-huit") and spelled codes ("l-t-c").
    .replace(/[-–—.,!?;:'"’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    // Split mixed alphanumerics STT emits as one word ("ltc348" -> "ltc" "348").
    .flatMap((token) => token.match(/\d+|[^\d\s]+/g) ?? [])
    .filter((token) => !FILLER.has(token))
}

function isNumberWord(token: string): boolean {
  return token in UNITS || token in TEENS || token in TENS || token in SCALES
}

/* -------------------------------------------------------------------------- */
/* Spoken numbers -> digit strings                                            */
/* -------------------------------------------------------------------------- */

/**
 * Collector numbers are read aloud as digit groups ("three forty eight"), not
 * as cardinals, so groups are concatenated rather than summed — except after an
 * explicit scale word, where "three hundred forty eight" must add up to 348.
 */
export function spokenToDigits(tokens: string[]): string | null {
  let out = ''
  /** Thousands already settled inside the current cardinal group. */
  let total = 0
  let current = 0
  let started = false
  /**
   * A scale word ("hundred", "mille") switches the group from digit-group
   * reading to true cardinal arithmetic: "three forty eight" is 3|48 but
   * "three hundred forty eight" is 300+40+8.
   */
  let cardinal = false
  let lastWasTens = false
  let consumedAny = false

  const flush = () => {
    if (started) out += String(total + current)
    total = 0
    current = 0
    started = false
    cardinal = false
    lastWasTens = false
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]

    if (/^\d+$/.test(token)) {
      flush()
      out += token
      consumedAny = true
      continue
    }

    // French 70/80/90: "soixante-dix", "quatre-vingt(s)", "quatre-vingt-dix".
    if (token === 'quatre' && (tokens[i + 1] === 'vingt' || tokens[i + 1] === 'vingts')) {
      if (started && !cardinal) flush()
      current += 80
      started = true
      lastWasTens = true
      consumedAny = true
      i += 1
      continue
    }
    if (token === 'soixante' && tokens[i + 1] && TEENS[tokens[i + 1]] !== undefined) {
      if (started && !cardinal) flush()
      current += 60 + TEENS[tokens[i + 1]]
      started = true
      lastWasTens = false
      consumedAny = true
      i += 1
      continue
    }

    if (token in SCALES) {
      const scale = SCALES[token]
      if (scale >= 1000) {
        total += (current || 1) * scale
        current = 0
      } else {
        current = (current || 1) * scale
      }
      started = true
      cardinal = true
      lastWasTens = false
      consumedAny = true
      continue
    }

    if (token in TENS) {
      // "quatre-vingt dix" is already consumed above; a bare tens starts a group.
      if (started && !cardinal) flush()
      current += TENS[token]
      started = true
      lastWasTens = true
      consumedAny = true
      continue
    }

    if (token in TEENS) {
      // "quatre-vingt dix" -> 90: a teen right after an 80 group adds into it.
      if (started && !cardinal && !(lastWasTens && current === 80)) flush()
      current += TEENS[token]
      started = true
      lastWasTens = false
      consumedAny = true
      continue
    }

    if (token in UNITS) {
      const value = UNITS[token]
      if (cardinal || lastWasTens) {
        current += value
        lastWasTens = false
      } else {
        flush()
        current = value
      }
      started = true
      consumedAny = true
      continue
    }

    return null // an unrecognised word means this is not a number
  }

  flush()
  return consumedAny && out ? out : null
}

/* -------------------------------------------------------------------------- */
/* Whole-utterance parsing                                                    */
/* -------------------------------------------------------------------------- */

export interface SpokenEntry {
  setCode: string | null
  collectorNumber: string
}

export interface ParseSpeechOptions {
  /** When a set is locked the utterance may be just the number. */
  setLocked: boolean
}

/**
 * Pulls an optional set code off the front, then reads the rest as a collector
 * number. Returns null when the utterance is not a card entry at all.
 */
export function parseSpokenEntry(
  transcript: string,
  { setLocked }: ParseSpeechOptions,
): SpokenEntry | null {
  const tokens = tokenize(transcript)
  if (!tokens.length) return null

  let index = 0
  let setCode: string | null = null

  // A leading run of letters is the set code: either one word ("ltc") or
  // spelled out letter by letter ("l t c" / "el tee cee").
  const letters: string[] = []
  while (index < tokens.length) {
    const token = tokens[index]
    if (isNumberWord(token)) break
    if (/^[a-z]$/.test(token)) {
      letters.push(token)
      index++
      continue
    }
    // "el tee cee" — accept a spelled letter mid-run, or at the very start when
    // the next token is also spelled out (so "sea 348" is not read as set "C").
    const named = LETTER_NAMES[token]
    if (named) {
      const next = tokens[index + 1]
      const nextIsLetter = !!next && (/^[a-z]$/.test(next) || !!LETTER_NAMES[next])
      if (letters.length || nextIsLetter) {
        letters.push(named)
        index++
        continue
      }
    }
    if (!letters.length && /^[a-z]{2,6}$/.test(token)) {
      letters.push(token)
      index++
      break
    }
    break
  }

  let candidate = letters.join('')

  // "mh 2 348" — a lone digit right after the letters belongs to the set code,
  // but only if there is still something left to read as a collector number.
  if (candidate && index < tokens.length - 1) {
    const next = tokens[index]
    const digit = /^\d$/.test(next) ? next : undefined
    if (digit && candidate.length <= 3) {
      candidate += digit
      index++
    }
  }

  if (candidate.length >= 2) {
    setCode = candidate.toUpperCase()
  } else if (candidate.length === 1 && !setLocked) {
    // Only trust a single letter as a set code when there is nothing else to go on.
    setCode = candidate.toUpperCase()
  } else {
    // Not a set code — rewind so the letter becomes a collector-number prefix.
    index -= letters.length
    if (index < 0) index = 0
  }

  const rest = tokens.slice(index)
  if (!rest.length) return null

  // Trailing "star" turns 348 into 348★.
  let star = false
  while (rest.length && STAR_WORDS.has(rest[rest.length - 1])) {
    star = true
    rest.pop()
  }

  // A leading letter belongs to the number itself ("S1" spoken as "s one").
  let prefix = ''
  while (rest.length > 1 && /^[a-z]$/.test(rest[0]) && !isNumberWord(rest[0])) {
    prefix += rest.shift()!
  }

  // A trailing letter is a variant suffix ("12a" spoken as "twelve a").
  let suffix = ''
  while (rest.length > 1) {
    const last = rest[rest.length - 1]
    const letter = /^[a-z]$/.test(last) ? last : LETTER_NAMES[last]
    if (!letter || isNumberWord(last)) break
    suffix = letter + suffix
    rest.pop()
  }

  const digits = spokenToDigits(rest)
  if (digits === null) return null

  const collectorNumber = `${prefix}${digits}${suffix}${star ? '★' : ''}`
  if (!collectorNumber) return null

  return { setCode, collectorNumber }
}

/** True when the utterance is a spoken undo rather than a card entry. */
export function isUndoUtterance(transcript: string): boolean {
  const tokens = tokenize(transcript)
  return tokens.length > 0 && tokens.length <= 2 && tokens.some((t) => UNDO_WORDS.has(t))
}

/** Speech locale that pairs with a card language, used as the initial value. */
export function localeForLanguage(language: LanguageCode): string {
  const match = SPEECH_LOCALES.find((l) => l.code.slice(0, 2) === language)
  return match?.code ?? 'en-US'
}
