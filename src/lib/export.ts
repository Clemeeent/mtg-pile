import type { CollectionEntry } from '../types'
import { languageInfo } from '../types'

const CSV_COLUMNS = [
  'Count',
  'Name',
  'Edition',
  'Condition',
  'Language',
  'Foil',
  'Collector Number',
] as const

/** RFC 4180 quoting — card names contain commas and quotes ("Ach! Hans, Run!"). */
function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function toMoxfieldCsv(entries: CollectionEntry[]): string {
  const rows = entries.map((e) =>
    [
      String(e.quantity),
      e.card.name,
      e.card.setCode,
      e.condition,
      languageInfo(e.language).moxfield,
      e.foil ? 'foil' : '',
      e.card.collectorNumber,
    ]
      .map(csvCell)
      .join(','),
  )
  return [CSV_COLUMNS.join(','), ...rows].join('\n')
}

/** `1 Card Name (LTC) 348 *F*` — the *F* suffix appears only for foils. */
export function toMoxfieldText(entries: CollectionEntry[]): string {
  return entries
    .map((e) => {
      const line = `${e.quantity} ${e.card.name} (${e.card.setCode}) ${e.card.collectorNumber}`
      return e.foil ? `${line} *F*` : line
    })
    .join('\n')
}

export function downloadCsv(entries: CollectionEntry[]): void {
  const stamp = new Date().toISOString().slice(0, 10)
  const blob = new Blob([toMoxfieldCsv(entries)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `mtg-collection-${stamp}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Clipboard API needs a secure context; fall back to a hidden textarea.
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}
