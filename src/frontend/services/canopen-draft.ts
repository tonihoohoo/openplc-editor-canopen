// SPDX-License-Identifier: GPL-3.0-only
import type { OpenPLCStore } from '../store'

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

/** Closes the active CANopen master or slave page through the unsaved-changes flow; false when another page is active. */
export function closeCanopenTab(store: OpenPLCStore): boolean {
  const state = store.getState()
  const name = state.editor.meta.name
  const isCanopen =
    (state.editor.type === 'plc-remote-device' &&
      state.project.data.remoteDevices?.some((d) => d.name === name && d.protocol === 'canopen')) ||
    (state.editor.type === 'plc-server' &&
      state.project.data.servers?.some((s) => s.name === name && s.protocol === 'canopen-slave'))
  if (!isCanopen) return false
  state.sharedWorkspaceActions.closeFile(name)
  return true
}
