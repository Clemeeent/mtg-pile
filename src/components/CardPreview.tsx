import { useEffect, useState } from 'react'
import type { LookupState } from '../hooks/useCardLookup'
import type { SetInfo } from '../lib/scryfall'
import type { StickyAttributes } from '../types'
import { languageInfo } from '../types'
import { ManaCost } from './ManaCost'

const RARITY_STYLES: Record<string, string> = {
  common: 'text-ink-300 border-ink-500',
  uncommon: 'text-[#c0d5e0] border-[#5c7a8a]',
  rare: 'text-[#e5c96b] border-[#8a7333]',
  mythic: 'text-[#f08a4b] border-[#9a4a1e]',
  special: 'text-[#d0a0e0] border-[#7a4a8a]',
  bonus: 'text-[#d0a0e0] border-[#7a4a8a]',
}

interface Props {
  lookup: LookupState
  sticky: StickyAttributes
  setInfo: SetInfo | null
  /** Shown before anything has been typed, so the pane is never blank. */
  placeholderHint: string
  className?: string
}

export function CardPreview({ lookup, sticky, setInfo, placeholderHint, className = '' }: Props) {
  const { card, status, error, languageFellBack } = lookup
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)

  // Track which image has actually decoded so we can cross-fade instead of
  // popping a half-painted card into the reserved frame.
  useEffect(() => {
    if (!card?.imageUrl) return
    const img = new Image()
    img.src = card.imageUrl
    let cancelled = false
    img
      .decode()
      .then(() => {
        if (!cancelled) setLoadedSrc(img.src)
      })
      .catch(() => {
        if (!cancelled) setLoadedSrc(img.src)
      })
    return () => {
      cancelled = true
    }
  }, [card?.imageUrl])

  const showCard = !!card
  const imageReady = showCard && loadedSrc === card.imageUrl
  const rarity = card ? (RARITY_STYLES[card.rarity] ?? RARITY_STYLES.common) : RARITY_STYLES.common

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {/* Fixed aspect frame: the layout must not shift as cards resolve. */}
      <div
        className={`relative w-full overflow-hidden rounded-xl border transition-colors duration-200 ${
          status === 'error'
            ? 'border-red-900/70 bg-red-950/20'
            : 'border-ink-750 bg-ink-900'
        }`}
        style={{ aspectRatio: '488 / 680' }}
      >
        {card?.imageUrl && (
          <img
            key={card.imageUrl}
            src={card.imageUrl}
            alt={card.name}
            draggable={false}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${
              imageReady ? 'opacity-100' : 'opacity-0'
            } ${status === 'loading' ? 'opacity-40' : ''}`}
          />
        )}

        {!showCard && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
            <div className="text-3xl text-ink-600" aria-hidden>▦</div>
            <p className="text-xs leading-relaxed text-ink-500">
              {status === 'error' ? 'No match' : placeholderHint}
            </p>
          </div>
        )}

        {sticky.foil && showCard && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 mix-blend-color-dodge opacity-40"
            style={{
              background:
                'linear-gradient(115deg, transparent 20%, rgba(120,190,255,.5) 35%, rgba(255,140,220,.45) 48%, rgba(255,230,120,.45) 60%, transparent 78%)',
            }}
          />
        )}

        {status === 'loading' && (
          <div className="absolute top-2 right-2 h-4 w-4 animate-spin rounded-full border-2 border-ink-500 border-t-flame-500" />
        )}
      </div>

      {/* Reserved metadata block — fixed min-height for the same reason. */}
      <div className="flex min-h-[104px] flex-col gap-1.5">
        {card ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[15px] leading-tight font-semibold text-ink-100">
                {card.printedName ?? card.name}
              </h2>
              <ManaCost cost={card.manaCost} className="mt-0.5 shrink-0" />
            </div>

            {card.printedName && card.printedName !== card.name && (
              <p className="text-xs text-ink-500">{card.name}</p>
            )}

            <p className="text-xs text-ink-400">{card.typeLine}</p>

            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded border border-ink-600 bg-ink-850 px-1.5 py-0.5 text-ink-300">
                {setInfo?.iconSvgUri && (
                  <img
                    src={setInfo.iconSvgUri}
                    alt=""
                    className="h-3 w-3 opacity-85 invert"
                    loading="lazy"
                  />
                )}
                <span className="font-mono font-semibold">{card.setCode}</span>
                <span className="text-ink-500">·</span>
                <span className="font-mono">{card.collectorNumber}</span>
              </span>

              <span className={`rounded border px-1.5 py-0.5 capitalize ${rarity}`}>
                {card.rarity}
              </span>

              {card.lang !== 'en' && (
                <span className="rounded border border-ink-600 bg-ink-850 px-1.5 py-0.5 text-ink-300 uppercase">
                  {card.lang}
                </span>
              )}

              {card.priceUsd && (
                <span className="rounded border border-ink-600 bg-ink-850 px-1.5 py-0.5 font-mono text-ink-400">
                  ${card.priceUsd}
                </span>
              )}
            </div>

            <p className="truncate text-[11px] text-ink-500">{card.setName}</p>

            {languageFellBack && (
              <p className="text-[11px] text-flame-400">
                No {languageInfo(sticky.language).label} printing — showing English. It will still
                be logged as {languageInfo(sticky.language).moxfield}.
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-ink-500">{error ?? '—'}</p>
        )}
      </div>
    </div>
  )
}
