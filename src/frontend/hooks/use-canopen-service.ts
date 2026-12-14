// SPDX-License-Identifier: GPL-3.0-only
import { useEffect, useMemo, useSyncExternalStore } from 'react'

import { useRuntime } from '../../middleware/shared/providers'
import type { CanopenOnlineResult } from '../../middleware/shared/utils/canopen/online'
import { useOpenPLCStoreApi } from '../store'

type Action = () => Promise<CanopenOnlineResult>
const gates = new WeakMap<object, ServiceGate>()
const refused = (message: string) => ({ ok: false as const, reason: 'service', message })
const uncertain = 'Service status is unknown. Refresh status before opening the bus again.'
class ServiceGate {
  owner: symbol | null = null
  state: 'idle' | 'pending' | 'unknown' = 'idle'
  listeners = new Set<() => void>()
  subscribe = (notify: () => void) => {
    this.listeners.add(notify)
    return () => {
      this.listeners.delete(notify)
    }
  }
  snapshot = () => this.state
  set(state: ServiceGate['state']) {
    this.state = state
    this.listeners.forEach((f) => f())
  }
}
export function useCanopenService() {
  const store = useOpenPLCStoreApi()
  const runtime = useRuntime()
  const gate = useMemo(() => {
    const g = gates.get(runtime) ?? new ServiceGate()
    gates.set(runtime, g)
    return g
  }, [runtime])
  const state = useSyncExternalStore(gate.subscribe, gate.snapshot)
  const service = useMemo(() => {
    let token = Symbol()
    let release: Action | null = null
    let pending: Promise<CanopenOnlineResult> | null = null
    const forget = () => {
      if (gate.owner === token) {
        gate.owner = null
        gate.set('idle')
      }
      token = Symbol()
      release = null
      pending = null
    }
    const close = async () => {
      if (gate.owner !== token) return
      if (pending) {
        const opening = pending
        release = null
        await opening
        return
      }
      const fn = release
      if (!fn) return
      release = null
      const current = token
      gate.set('pending')
      const result = await fn().catch(() => refused(uncertain))
      if (current !== token) return
      gate.owner = null
      gate.set(result.ok ? 'idle' : 'unknown')
    }
    const open = async (start: Action, end: Action): Promise<CanopenOnlineResult> => {
      if (gate.state === 'unknown') return refused(uncertain)
      if (gate.owner) return refused('Wait for the current service to close.')
      gate.owner = token
      const current = token
      release = end
      gate.set('pending')
      const session = store.getState().runtimeConnection
      pending = start().catch(() => refused(uncertain))
      const result = await pending
      if (current !== token) return refused('The connection changed.')
      const live = store.getState().runtimeConnection
      if (
        live.ipAddress !== session.ipAddress ||
        live.jwtToken !== session.jwtToken ||
        live.connectionStatus !== session.connectionStatus ||
        ['RUNNING', 'TRANSITIONING'].includes(String(live.plcStatus))
      ) {
        forget()
        return refused('The connection changed.')
      }
      pending = null
      if (!result.ok) {
        release = null
        gate.owner = null
        gate.set(
          result.abortCode === undefined && ['timeout', 'error', 'service'].includes(result.reason)
            ? 'unknown'
            : 'idle',
        )
      } else if (!release) {
        release = end
        await close()
        return refused('The opening was cancelled.')
      } else gate.set('idle')
      return result
    }
    return {
      open,
      close,
      forget,
      resolve: () => {
        if (gate.state === 'unknown') gate.set('idle')
      },
    }
  }, [gate, store])
  useEffect(
    () =>
      store.subscribe((next, prev) => {
        const a = next.runtimeConnection,
          b = prev.runtimeConnection
        if (
          a.ipAddress !== b.ipAddress ||
          a.jwtToken !== b.jwtToken ||
          a.connectionStatus !== b.connectionStatus ||
          (a.plcStatus !== b.plcStatus && ['RUNNING', 'TRANSITIONING'].includes(String(a.plcStatus)))
        )
          service.forget()
      }),
    [store, service],
  )
  return { service, state, resolve: service.resolve }
}
