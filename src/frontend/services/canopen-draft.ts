// SPDX-License-Identifier: GPL-3.0-only
// Only the currently focused project control can have a pending edit.
// Native menu commands leave focus in the renderer.
const pending = new WeakMap<Element, () => boolean | void>()
export function registerCanopenDraft(element: Element, commit: () => boolean | void) {
  pending.set(element, commit)
  return () => {
    pending.delete(element)
  }
}
export const decidingCanopenClose = () =>
  typeof document !== 'undefined' && !!document.querySelector('[data-canopen-close-decision]')

export function flushCanopenDraft() {
  if (typeof document === 'undefined' || !document.activeElement) return true
  if (decidingCanopenClose()) return false
  const field = document.activeElement
  if (pending.get(field)?.() !== false) return true
  field.scrollIntoView?.({ block: 'nearest' })
  return false
}
