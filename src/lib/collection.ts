import type { CardPrinting, CollectionEntry, Condition, LanguageCode } from '../types'
import { entryKey, entryKeyOf } from '../types'

/**
 * Undo is expressed as inverse operations rather than whole-state snapshots, so
 * the history stays cheap no matter how large the collection gets.
 */
export type UndoOp =
  | { type: 'add'; entryId: string; delta: number; created: boolean; label: string }
  | { type: 'remove'; entry: CollectionEntry; index: number; label: string }
  | { type: 'quantity'; entryId: string; previous: number; label: string }

const UNDO_LIMIT = 100

export interface CollectionState {
  entries: CollectionEntry[]
  undoStack: UndoOp[]
}

export type CollectionAction =
  | {
      type: 'add'
      card: CardPrinting
      quantity: number
      foil: boolean
      condition: Condition
      language: LanguageCode
    }
  | { type: 'remove'; id: string }
  | { type: 'setQuantity'; id: string; quantity: number }
  | { type: 'undo' }
  | { type: 'clear' }
  | { type: 'hydrate'; entries: CollectionEntry[] }

function pushUndo(stack: UndoOp[], op: UndoOp): UndoOp[] {
  const next = [...stack, op]
  return next.length > UNDO_LIMIT ? next.slice(next.length - UNDO_LIMIT) : next
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `e_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function collectionReducer(
  state: CollectionState,
  action: CollectionAction,
): CollectionState {
  switch (action.type) {
    case 'hydrate':
      return { entries: action.entries, undoStack: [] }

    case 'add': {
      const { card, quantity, foil, condition, language } = action
      const key = entryKey(card.setCode, card.collectorNumber, foil, condition, language)
      const index = state.entries.findIndex((e) => entryKeyOf(e) === key)
      const now = Date.now()
      const label = `${quantity}× ${card.name}`

      if (index >= 0) {
        // Same printing/foil/condition/language already listed — merge into it.
        const existing = state.entries[index]
        const entries = [...state.entries]
        entries[index] = {
          ...existing,
          quantity: existing.quantity + quantity,
          updatedAt: now,
        }
        return {
          entries,
          undoStack: pushUndo(state.undoStack, {
            type: 'add',
            entryId: existing.id,
            delta: quantity,
            created: false,
            label,
          }),
        }
      }

      const entry: CollectionEntry = {
        id: newId(),
        quantity,
        foil,
        condition,
        language,
        addedAt: now,
        updatedAt: now,
        card,
      }
      return {
        // Newest first: the row you just added is always the one in view.
        entries: [entry, ...state.entries],
        undoStack: pushUndo(state.undoStack, {
          type: 'add',
          entryId: entry.id,
          delta: quantity,
          created: true,
          label,
        }),
      }
    }

    case 'remove': {
      const index = state.entries.findIndex((e) => e.id === action.id)
      if (index < 0) return state
      const entry = state.entries[index]
      return {
        entries: state.entries.filter((e) => e.id !== action.id),
        undoStack: pushUndo(state.undoStack, {
          type: 'remove',
          entry,
          index,
          label: `removed ${entry.card.name}`,
        }),
      }
    }

    case 'setQuantity': {
      const quantity = Math.max(0, Math.floor(action.quantity))
      const index = state.entries.findIndex((e) => e.id === action.id)
      if (index < 0) return state
      const existing = state.entries[index]
      if (existing.quantity === quantity) return state

      if (quantity === 0) {
        return collectionReducer(state, { type: 'remove', id: action.id })
      }

      const entries = [...state.entries]
      entries[index] = { ...existing, quantity, updatedAt: Date.now() }
      return {
        entries,
        undoStack: pushUndo(state.undoStack, {
          type: 'quantity',
          entryId: action.id,
          previous: existing.quantity,
          label: `${existing.card.name} quantity`,
        }),
      }
    }

    case 'undo': {
      const op = state.undoStack[state.undoStack.length - 1]
      if (!op) return state
      const undoStack = state.undoStack.slice(0, -1)

      switch (op.type) {
        case 'add': {
          const index = state.entries.findIndex((e) => e.id === op.entryId)
          if (index < 0) return { ...state, undoStack }
          if (op.created) {
            return { entries: state.entries.filter((e) => e.id !== op.entryId), undoStack }
          }
          const entries = [...state.entries]
          const remaining = entries[index].quantity - op.delta
          if (remaining <= 0) {
            return { entries: entries.filter((e) => e.id !== op.entryId), undoStack }
          }
          entries[index] = { ...entries[index], quantity: remaining }
          return { entries, undoStack }
        }
        case 'remove': {
          const entries = [...state.entries]
          entries.splice(Math.min(op.index, entries.length), 0, op.entry)
          return { entries, undoStack }
        }
        case 'quantity': {
          const index = state.entries.findIndex((e) => e.id === op.entryId)
          if (index < 0) return { ...state, undoStack }
          const entries = [...state.entries]
          entries[index] = { ...entries[index], quantity: op.previous }
          return { entries, undoStack }
        }
      }
      return { ...state, undoStack }
    }

    case 'clear':
      return { entries: [], undoStack: [] }

    default:
      return state
  }
}

export function totalCards(entries: CollectionEntry[]): number {
  return entries.reduce((sum, e) => sum + e.quantity, 0)
}
