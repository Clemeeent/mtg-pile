import { useCallback, useEffect, useRef, useState } from 'react'
import { NetworkError, NotFoundError, lookupCard } from '../lib/scryfall'
import type { LookupResult } from '../lib/scryfall'
import type { CardPrinting } from '../types'

const DEBOUNCE_MS = 250

export interface LookupQuery {
  setCode: string
  collectorNumber: string
  language: string
}

export type LookupStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface LookupState {
  status: LookupStatus
  card: CardPrinting | null
  error: string | null
  /** Set when the requested language had no printing and English was shown. */
  languageFellBack: boolean
  /** The query this result belongs to; lets callers check it is still current. */
  key: string
}

const IDLE: LookupState = {
  status: 'idle',
  card: null,
  error: null,
  languageFellBack: false,
  key: '',
}

export function queryId(q: LookupQuery | null): string {
  return q ? `${q.setCode.toLowerCase()}/${q.collectorNumber}/${q.language}` : ''
}

function messageFor(err: unknown, q: LookupQuery): string {
  if (err instanceof NotFoundError) {
    return `No card ${q.setCode.toUpperCase()} ${q.collectorNumber} — check the number.`
  }
  if (err instanceof NetworkError) return err.message
  return 'Lookup failed. Try again.'
}

/**
 * Debounced preview lookup, plus `resolve()` for the Enter path: if the user
 * types a number and hits Enter inside the debounce window, the add must still
 * go through immediately instead of waiting for the preview to catch up.
 */
export function useCardLookup(query: LookupQuery | null) {
  const [state, setState] = useState<LookupState>(IDLE)
  const abortRef = useRef<AbortController | null>(null)
  const currentIdRef = useRef('')
  const queryRef = useRef<LookupQuery | null>(query)
  queryRef.current = query

  const id = queryId(query)
  currentIdRef.current = id

  useEffect(() => {
    abortRef.current?.abort()

    if (!query || !query.setCode || !query.collectorNumber) {
      setState(IDLE)
      return
    }

    // Keep the previous card on screen while the next one loads so the preview
    // pane never flashes empty mid-typing.
    setState((prev) => ({ ...prev, status: 'loading', error: null, key: id }))

    const controller = new AbortController()
    abortRef.current = controller
    const timer = setTimeout(async () => {
      try {
        const { card, languageFellBack } = await lookupCard(
          query.setCode,
          query.collectorNumber,
          query.language,
          controller.signal,
        )
        if (controller.signal.aborted || currentIdRef.current !== id) return
        setState({ status: 'ready', card, error: null, languageFellBack, key: id })
      } catch (err) {
        if (controller.signal.aborted || currentIdRef.current !== id) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setState({
          status: 'error',
          card: null,
          error: messageFor(err, query),
          languageFellBack: false,
          key: id,
        })
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  /**
   * Resolves the current query now. Repeats of an already-fetched printing are
   * served from the module-level cache, so this is usually synchronous-fast.
   */
  const resolve = useCallback(async (): Promise<LookupResult> => {
    const q = queryRef.current
    if (!q || !q.setCode || !q.collectorNumber) {
      throw new NotFoundError('Nothing to look up.')
    }
    try {
      return await lookupCard(q.setCode, q.collectorNumber, q.language)
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setState({
          status: 'error',
          card: null,
          error: messageFor(err, q),
          languageFellBack: false,
          key: queryId(q),
        })
      }
      throw err
    }
  }, [])

  const clear = useCallback(() => setState(IDLE), [])

  return { state, resolve, clear }
}
