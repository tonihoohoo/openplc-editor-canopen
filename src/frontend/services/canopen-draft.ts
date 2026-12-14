// SPDX-License-Identifier: GPL-3.0-only

/** A CANopen field whose typed text has not reached the project yet. */
export type CanopenDraft = {
  /** Commits the text; false when the field refuses it and keeps it on screen. */
  commit: () => boolean | void
  /** Puts the field back to its current value. */
  revert: () => void
  /** Whether the text differs from the current value. */
  dirty: () => boolean
}

// Only the currently focused project control can have a pending edit.
// Native menu commands leave focus in the renderer.
const pending = new WeakMap<Element, CanopenDraft>()

export function registerCanopenDraft(element: Element, draft: CanopenDraft) {
  pending.set(element, draft)
  return () => {
    pending.delete(element)
  }
}

const focusedDraft = (): { field: Element; draft: CanopenDraft } | null => {
  if (typeof document === 'undefined' || !document.activeElement) return null
  const field = document.activeElement
  const draft = pending.get(field)
  return draft ? { field, draft } : null
}

/** Commits the focused CANopen field before a save; false when it refuses its value. */
export function flushCanopenDraft() {
  const focused = focusedDraft()
  if (!focused || focused.draft.commit() !== false) return true
  focused.field.scrollIntoView?.({ block: 'nearest' })
  return false
}

/** True when the focused CANopen field holds typed text, which Undo reverts instead of a page change. */
export function revertCanopenDraft(): boolean {
  const focused = focusedDraft()
  if (!focused?.draft.dirty()) return false
  focused.draft.revert()
  return true
}
