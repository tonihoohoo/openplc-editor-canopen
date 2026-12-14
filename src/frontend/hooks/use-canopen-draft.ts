// SPDX-License-Identifier: GPL-3.0-only
import { registerCanopenDraft } from '@root/frontend/services/canopen-draft'
import { markCanopenPageUnsaved } from '@root/frontend/services/canopen-history'
import { useOpenPLCStoreApi } from '@root/frontend/store'
import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * Registers a CANopen field for the save paths, marks its page unsaved at the first typed change,
 * and commits a changed value when the field leaves the screen without a blur.
 */
export function useCanopenDraft<T extends HTMLElement>(
  commit: (saving?: boolean) => boolean | void,
  dirty: boolean,
  revert: () => void,
) {
  const store = useOpenPLCStoreApi()
  const ref = useRef<T>(null)
  const latest = useRef({ commit, dirty, revert })
  latest.current = { commit, dirty, revert }

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const project = store.getState().project.meta.path
    const unregister = registerCanopenDraft(element, {
      commit: () => latest.current.commit(true),
      revert: () => latest.current.revert(),
      dirty: () => latest.current.dirty,
    })
    return () => {
      unregister()
      // Runs before the field leaves the DOM: only a field still focused has text no blur committed.
      const focused = typeof document !== 'undefined' && document.activeElement === element
      if (focused && latest.current.dirty && store.getState().project.meta.path === project) latest.current.commit()
    }
  }, [store])

  useEffect(() => {
    if (dirty) markCanopenPageUnsaved(store)
  }, [dirty, store])

  return ref
}
