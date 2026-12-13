// SPDX-License-Identifier: GPL-3.0-only
import { registerCanopenDraft } from '@root/frontend/services/canopen-draft'
import { useLayoutEffect, useRef } from 'react'

export function useCanopenDraft<T extends HTMLElement>(commit: (saving?: boolean) => boolean | void) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    if (ref.current) return registerCanopenDraft(ref.current, () => commit(true))
  })
  return ref
}
