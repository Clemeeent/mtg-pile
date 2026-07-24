import { useCallback, useEffect, useRef, useState } from 'react'

/* The Web Speech API is still vendor-prefixed in Chrome and absent elsewhere,
 * so the minimum surface this app uses is declared locally. */
interface SpeechAlternative {
  transcript: string
  confidence: number
}
interface SpeechResult {
  readonly length: number
  isFinal: boolean
  [index: number]: SpeechAlternative
}
interface SpeechResultList {
  readonly length: number
  [index: number]: SpeechResult
}
interface SpeechRecognitionEventLike extends Event {
  resultIndex: number
  results: SpeechResultList
}
interface SpeechRecognitionErrorEventLike extends Event {
  error: string
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone blocked — allow mic access for this site, then try again.',
  'service-not-allowed': 'Speech service unavailable in this browser.',
  'audio-capture': 'No microphone found.',
  network: 'Speech recognition needs a network connection.',
}

interface Options {
  lang: string
  /** Fired once per final utterance. */
  onResult: (transcript: string) => void
}

export function useSpeechRecognition({ lang, onResult }: Options) {
  const supported = useRef(getConstructor() !== null).current

  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const wantListeningRef = useRef(false)
  const langRef = useRef(lang)
  langRef.current = lang

  // Held in a ref so a changing callback never has to tear down the stream.
  const onResultRef = useRef(onResult)
  onResultRef.current = onResult

  const stop = useCallback(() => {
    wantListeningRef.current = false
    setListening(false)
    setInterim('')
    const recognition = recognitionRef.current
    recognitionRef.current = null
    if (recognition) {
      recognition.onend = null
      recognition.onresult = null
      recognition.onerror = null
      try {
        recognition.abort()
      } catch {
        // Already stopped; nothing to clean up.
      }
    }
  }, [])

  const start = useCallback(() => {
    const Ctor = getConstructor()
    if (!Ctor || recognitionRef.current) return

    setError(null)
    wantListeningRef.current = true

    const recognition = new Ctor()
    recognition.lang = langRef.current
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    recognition.onstart = () => setListening(true)

    recognition.onresult = (event) => {
      let pending = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const transcript = result[0]?.transcript ?? ''
        if (result.isFinal) {
          const finalText = transcript.trim()
          if (finalText) onResultRef.current(finalText)
        } else {
          pending += transcript
        }
      }
      setInterim(pending.trim())
    }

    recognition.onerror = (event) => {
      // Silence between cards is normal — only surface real failures.
      if (event.error === 'no-speech' || event.error === 'aborted') return
      setError(ERROR_MESSAGES[event.error] ?? `Speech error: ${event.error}`)
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        wantListeningRef.current = false
        setListening(false)
      }
    }

    recognition.onend = () => {
      setInterim('')
      // Chrome ends the stream after a pause; restart to stay hands-free.
      if (wantListeningRef.current && recognitionRef.current === recognition) {
        try {
          recognition.start()
          return
        } catch {
          // Restart raced with a teardown — fall through and mark it stopped.
        }
      }
      setListening(false)
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch (err) {
      recognitionRef.current = null
      wantListeningRef.current = false
      setListening(false)
      setError(err instanceof Error ? err.message : 'Could not start the microphone.')
    }
  }, [])

  const toggle = useCallback(() => {
    if (wantListeningRef.current) stop()
    else start()
  }, [start, stop])

  // A locale change has to be applied to a fresh recognition instance.
  useEffect(() => {
    if (!wantListeningRef.current) return
    stop()
    start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  useEffect(() => stop, [stop])

  return { supported, listening, interim, error, start, stop, toggle }
}
