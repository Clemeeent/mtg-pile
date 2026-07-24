import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { CardPreview } from './components/CardPreview'
import { CollectionPanel } from './components/CollectionPanel'
import { ControlsRow } from './components/ControlsRow'
import { EntryInput } from './components/EntryInput'
import { ShortcutList } from './components/ShortcutList'
import { VoiceButton } from './components/VoiceButton'
import { queryId, useCardLookup } from './hooks/useCardLookup'
import type { LookupQuery } from './hooks/useCardLookup'
import { useSpeechRecognition } from './hooks/useSpeechRecognition'
import { collectionReducer, totalCards } from './lib/collection'
import { copyText, downloadCsv, toMoxfieldText } from './lib/export'
import { parseEntryInput } from './lib/parse'
import { NotFoundError, loadSets, lookupCard } from './lib/scryfall'
import type { SetInfo } from './lib/scryfall'
import { defaultSpeechLocale, isUndoUtterance, parseSpokenEntry } from './lib/speech'
import { loadState, saveState } from './lib/storage'
import { CONDITIONS } from './types'
import type { CardPrinting, LanguageCode, StickyAttributes } from './types'

const initial = loadState()

/** Feedback for the one status line under the input, typed or spoken alike. */
type LastAction = { kind: 'ok' | 'bad' | 'info'; text: string } | null

export default function App() {
  const [{ entries, undoStack }, dispatch] = useReducer(collectionReducer, {
    entries: initial.entries,
    undoStack: [],
  })

  const [sticky, setSticky] = useState<StickyAttributes>(initial.sticky)
  const [setCode, setSetCode] = useState(initial.setCode)
  const [setLocked, setSetLocked] = useState(initial.setLocked)
  const [collapsed, setCollapsed] = useState(initial.collectionCollapsed)
  const [input, setInput] = useState('')
  const [quantity, setQuantityRaw] = useState(1)
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [flashId, setFlashId] = useState<string | null>(null)
  const [lastAction, setLastAction] = useState<LastAction>(null)
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle')
  const [sets, setSets] = useState<Map<string, SetInfo>>(new Map())

  // Voice entry is opt-in and intentionally not restored on reload.
  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const [speechLocale, setSpeechLocale] = useState(initial.speechLocale || defaultSpeechLocale())

  const inputRef = useRef<HTMLInputElement>(null)
  const setFieldRef = useRef<HTMLInputElement>(null)
  const inputValueRef = useRef(input)
  inputValueRef.current = input

  const focusInput = useCallback(() => inputRef.current?.focus(), [])

  /* ---------------------------------------------------------------- lookup */

  const parsed = useMemo(
    () => parseEntryInput(input, setLocked ? setCode : null, sets),
    [input, setLocked, setCode, sets],
  )

  const query = useMemo<LookupQuery | null>(
    () =>
      parsed
        ? {
            setCode: parsed.setCode,
            collectorNumber: parsed.collectorNumber,
            language: sticky.language,
          }
        : null,
    [parsed, sticky.language],
  )

  const lookup = useCardLookup(query)

  /* --------------------------------------------------------- side effects */

  useEffect(() => {
    saveState({ entries, sticky, setCode, setLocked, speechLocale, collectionCollapsed: collapsed })
  }, [entries, sticky, setCode, setLocked, speechLocale, collapsed])

  useEffect(() => {
    loadSets().then(setSets)
  }, [])

  useEffect(() => {
    focusInput()
  }, [focusInput])

  // Highlight whichever row the last add landed on — new row or merged duplicate.
  useEffect(() => {
    const op = undoStack[undoStack.length - 1]
    if (op?.type !== 'add') return
    setFlashId(op.entryId)
    const timer = setTimeout(() => setFlashId(null), 900)
    return () => clearTimeout(timer)
  }, [undoStack])

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = setTimeout(() => setCopyState('idle'), 1600)
    return () => clearTimeout(timer)
  }, [copyState])

  /* -------------------------------------------------------------- actions */

  const setQuantity = useCallback((next: number) => {
    setQuantityRaw(Math.min(999, Math.max(1, Math.floor(next) || 1)))
  }, [])

  const patchSticky = useCallback((patch: Partial<StickyAttributes>) => {
    setSticky((prev) => ({ ...prev, ...patch }))
  }, [])

  const addCard = useCallback(
    (card: CardPrinting, qty: number, note?: string) => {
      dispatch({
        type: 'add',
        card,
        quantity: qty,
        foil: sticky.foil,
        condition: sticky.condition,
        language: sticky.language,
      })
      setInput('')
      setQuantityRaw(1)
      setFormError(null)
      setLastAction({
        kind: 'ok',
        text: note ?? `added ${qty > 1 ? `${qty}× ` : ''}${card.name}`,
      })
      lookup.clear()
      focusInput()
    },
    [focusInput, lookup, sticky],
  )

  const undo = useCallback(() => {
    const op = undoStack[undoStack.length - 1]
    if (!op) return
    dispatch({ type: 'undo' })
    setLastAction({ kind: 'info', text: `undid ${op.label}` })
    focusInput()
  }, [focusInput, undoStack])

  const submit = useCallback(
    async (qty: number) => {
      if (!query) {
        setFormError(
          setLocked
            ? 'Enter a collector number.'
            : 'Type a set code and collector number, e.g. "LTC 348".',
        )
        return
      }

      // Fast path: the debounced preview already resolved this exact query, so
      // the add is synchronous and the loop never stalls.
      const { state } = lookup
      if (state.status === 'ready' && state.card && state.key === queryId(query)) {
        addCard(state.card, qty)
        return
      }

      // Slow path: Enter beat the debounce. Resolve now rather than making the
      // user press Enter twice.
      const inputAtSubmit = inputValueRef.current
      setPending(true)
      try {
        const { card } = await lookup.resolve()
        // If they kept typing while this was in flight, do not clobber it.
        if (inputValueRef.current !== inputAtSubmit) return
        addCard(card, qty)
      } catch {
        // The message is already on screen and the input is intentionally left
        // untouched — a 404 is usually a one-character typo.
        focusInput()
      } finally {
        setPending(false)
      }
    },
    [addCard, focusInput, lookup, query, setLocked],
  )

  const toggleLock = useCallback(() => {
    setSetLocked((locked) => {
      const next = !locked
      // Locking mid-entry: promote whatever set was typed inline into the field.
      if (next && !setCode && parsed) setSetCode(parsed.setCode.toUpperCase())
      return next
    })
    focusInput()
  }, [focusInput, parsed, setCode])

  const handleCopy = useCallback(async () => {
    const ok = await copyText(toMoxfieldText(entries))
    setCopyState(ok ? 'done' : 'failed')
  }, [entries])

  const handleClearAll = useCallback(() => {
    if (!confirm(`Delete all ${entries.length} rows? This cannot be undone.`)) return
    dispatch({ type: 'clear' })
    setLastAction(null)
    focusInput()
  }, [entries.length, focusInput])

  /* ---------------------------------------------------------------- voice */

  // The recognition stream outlives any single render, so everything it needs
  // is read through a ref rather than captured in a closure.
  const voiceContext = useRef({ setLocked, setCode, sticky, addCard })
  voiceContext.current = { setLocked, setCode, sticky, addCard }

  const handleUtterance = useCallback(async (transcript: string) => {
    const quoted = `“${transcript}”`

    if (isUndoUtterance(transcript)) {
      dispatch({ type: 'undo' })
      setLastAction({ kind: 'info', text: `${quoted} — undid last add` })
      return
    }

    const ctx = voiceContext.current
    const spoken = parseSpokenEntry(transcript, { setLocked: ctx.setLocked })
    if (!spoken) {
      setLastAction({ kind: 'bad', text: `${quoted} — no collector number in that` })
      return
    }

    const set = spoken.setCode ?? (ctx.setLocked ? ctx.setCode : '')
    if (!set) {
      setLastAction({ kind: 'bad', text: `${quoted} — say the set code too, or lock a set` })
      return
    }

    // Mirror the utterance into the input so the preview reacts and, on a bad
    // read, the text is sitting there ready to be corrected by hand.
    setInput(
      ctx.setLocked && !spoken.setCode ? spoken.collectorNumber : `${set} ${spoken.collectorNumber}`,
    )

    try {
      const { card } = await lookupCard(set, spoken.collectorNumber, ctx.sticky.language)
      voiceContext.current.addCard(card, 1, `${quoted} → added ${card.name}`)
    } catch (err) {
      setLastAction({
        kind: 'bad',
        text:
          err instanceof NotFoundError
            ? `${quoted} — no ${set.toUpperCase()} ${spoken.collectorNumber}`
            : `${quoted} — lookup failed`,
      })
    }
  }, [])

  const speech = useSpeechRecognition({ lang: speechLocale, onResult: handleUtterance })
  const { start: startSpeech, stop: stopSpeech } = speech

  const toggleVoice = useCallback(() => {
    if (voiceEnabled) {
      stopSpeech()
      setVoiceEnabled(false)
    } else {
      startSpeech()
      setVoiceEnabled(true)
    }
    focusInput()
  }, [focusInput, startSpeech, stopSpeech, voiceEnabled])

  // A permission or service failure turns the mode back off by itself.
  useEffect(() => {
    if (speech.error && !speech.listening) setVoiceEnabled(false)
  }, [speech.error, speech.listening])

  /* ------------------------------------------------------ global shortcuts */

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey

      if (mod && !e.shiftKey && e.code === 'KeyZ') {
        e.preventDefault()
        undo()
        return
      }

      // Alt combos are matched on e.code: on macOS ⌥F produces "ƒ", not "f".
      if (e.altKey && !mod) {
        switch (e.code) {
          case 'KeyF':
            e.preventDefault()
            patchSticky({ foil: !sticky.foil })
            return
          case 'KeyC': {
            e.preventDefault()
            const next = CONDITIONS[(CONDITIONS.indexOf(sticky.condition) + 1) % CONDITIONS.length]
            patchSticky({ condition: next })
            return
          }
          case 'KeyG':
            e.preventDefault()
            patchSticky({ language: sticky.language === 'en' ? 'fr' : ('en' as LanguageCode) })
            return
          case 'KeyL':
            e.preventDefault()
            toggleLock()
            return
          case 'KeyS':
            e.preventDefault()
            setFieldRef.current?.select()
            return
          case 'KeyV':
            e.preventDefault()
            toggleVoice()
            return
          case 'KeyK':
            e.preventDefault()
            setCollapsed((value) => !value)
            focusInput()
            return
        }
      }

      // Any stray keystroke lands in the entry field — the loop should never
      // need the mouse to get focus back.
      const active = document.activeElement
      const inField =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement
      if (!inField && !mod && !e.altKey && (e.key.length === 1 || e.key === 'Backspace')) {
        focusInput()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [focusInput, patchSticky, sticky, toggleLock, toggleVoice, undo])

  /* --------------------------------------------------------------- render */

  const total = useMemo(() => totalCards(entries), [entries])
  const activeSetCode = (setLocked ? setCode : (parsed?.setCode ?? setCode)).toLowerCase()
  const activeSet = sets.get(activeSetCode) ?? null
  const previewSet = lookup.state.card
    ? (sets.get(lookup.state.card.setCode.toLowerCase()) ?? null)
    : activeSet

  const error = speech.error ?? formError ?? lookup.state.error
  const busy = pending || lookup.state.status === 'loading'

  return (
    <div className="flex h-dvh bg-ink-950">
      <main className="relative flex min-w-0 flex-1 flex-col overflow-y-auto px-8 py-6">
        <span className="absolute top-4 left-5 text-[11px] font-bold tracking-wide text-ink-500 select-none">
          Pile
        </span>

        {/* m-auto rather than justify-center: it centres without clipping the
            top of the stack on short windows. */}
        <div className="m-auto flex w-full flex-col items-center gap-7 py-4">
          <div className="flex w-full max-w-[540px] flex-col gap-2">
            <div className="flex gap-2">
              <EntryInput
                ref={inputRef}
                value={input}
                quantity={quantity}
                locked={setLocked && !!setCode}
                busy={busy}
                hasError={!!error}
                onChange={(value) => {
                  setInput(value)
                  setFormError(null)
                }}
                onQuantityChange={setQuantity}
                onSubmit={submit}
                onToggleFoil={() => patchSticky({ foil: !sticky.foil })}
                onClear={() => {
                  setInput('')
                  setFormError(null)
                  lookup.clear()
                }}
              />
              <VoiceButton
                supported={speech.supported}
                enabled={voiceEnabled}
                listening={speech.listening}
                onToggle={toggleVoice}
              />
            </div>

            <ControlsRow
              ref={setFieldRef}
              sticky={sticky}
              setCode={setCode}
              setLocked={setLocked}
              setInfo={activeSet}
              quantity={quantity}
              canUndo={undoStack.length > 0}
              voiceEnabled={voiceEnabled}
              speechLocale={speechLocale}
              onSticky={patchSticky}
              onSetCode={setSetCode}
              onToggleLock={toggleLock}
              onQuantity={setQuantity}
              onUndo={undo}
              onSpeechLocale={setSpeechLocale}
              onAfterChange={focusInput}
            />

            <StatusLine
              error={error}
              interim={voiceEnabled ? speech.interim : ''}
              lastAction={lastAction}
              hint={
                setLocked && setCode
                  ? 'Type the collector number, then Enter'
                  : 'Type LTC348 or LTC 348, then Enter'
              }
            />
          </div>

          <CardPreview
            className="w-[228px]"
            lookup={lookup.state}
            sticky={sticky}
            setInfo={previewSet}
            placeholderHint={
              setLocked && setCode
                ? `Type a collector number in ${setCode}`
                : 'Type a set code and number'
            }
          />
        </div>

        <ShortcutList className="pointer-events-auto absolute right-5 bottom-4 hidden lg:grid" />
      </main>

      <CollectionPanel
        entries={entries}
        sets={sets}
        totalCards={total}
        flashId={flashId}
        collapsed={collapsed}
        copyState={copyState}
        onToggleCollapsed={() => {
          setCollapsed((value) => !value)
          focusInput()
        }}
        onSetQuantity={(id, q) => dispatch({ type: 'setQuantity', id, quantity: q })}
        onRemove={(id) => dispatch({ type: 'remove', id })}
        onDownloadCsv={() => {
          downloadCsv(entries)
          focusInput()
        }}
        onCopyText={handleCopy}
        onClearAll={handleClearAll}
      />
    </div>
  )
}

/** One reserved line: errors win, then live speech, then the last result. */
function StatusLine({
  error,
  interim,
  lastAction,
  hint,
}: {
  error: string | null
  interim: string
  lastAction: LastAction
  hint: string
}) {
  let content = <span className="text-ink-500">{hint}</span>

  if (error) content = <span className="text-red-400">{error}</span>
  else if (interim) content = <span className="text-ink-400 italic">“{interim}”</span>
  else if (lastAction)
    content = (
      <span
        className={
          lastAction.kind === 'ok'
            ? 'text-emerald-400'
            : lastAction.kind === 'bad'
              ? 'text-red-400'
              : 'text-ink-500'
        }
      >
        {lastAction.text}
      </span>
    )

  return <p className="min-h-[16px] truncate px-0.5 text-xs">{content}</p>
}
