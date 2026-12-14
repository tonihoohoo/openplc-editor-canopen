// SPDX-License-Identifier: GPL-3.0-only
import type { CanopenConfig, CanopenSlaveConfig } from '../../middleware/shared/ports/canopen-types'
import type { OpenPLCStore } from '../store'
import { revertCanopenDraft } from './canopen-draft'

type Kind = 'master' | 'slave'
type Config = CanopenConfig | CanopenSlaveConfig
/** One change: `before` is put back by the next step, `after` is the stored object it expects. */
type Step = { before: Config; after: Config }
type History = { kind: Kind; past: Step[]; future: Step[] }

const MAX_STEPS = 100
const histories = new WeakMap<OpenPLCStore, Map<string, History>>()

const historiesOf = (store: OpenPLCStore) => {
  let map = histories.get(store)
  if (!map) {
    map = new Map()
    histories.set(store, map)
  }
  return map
}

const read = (store: OpenPLCStore, kind: Kind, name: string): Config | undefined => {
  const data = store.getState().project.data
  return kind === 'master'
    ? data.remoteDevices?.find((d) => d.name === name && d.protocol === 'canopen')?.canopenConfig
    : data.servers?.find((s) => s.name === name && s.protocol === 'canopen-slave')?.canopenSlaveConfig
}

const isMaster = (config: Config): config is CanopenConfig => 'network' in config

const write = (store: OpenPLCStore, kind: Kind, name: string, config: Config) => {
  const actions = store.getState().projectActions
  if (kind === 'master') return isMaster(config) ? actions.updateCanopenConfig(name, config).ok : false
  return isMaster(config) ? false : actions.updateCanopenSlaveConfig(name, config).ok
}

const cleanStateOf = (kind: Kind, config: Config) =>
  kind === 'master' ? { canopenConfig: config } : { canopenSlaveConfig: config }

/** Marks the page unsaved after a change; keeps `previous` for Don't Save while the page was saved. */
function markChanged(store: OpenPLCStore, kind: Kind, name: string, previous: Config) {
  const state = store.getState()
  if (state.files[name]?.saved) state.fileActions.updateFile({ name, cleanState: cleanStateOf(kind, previous) })
  state.sharedWorkspaceActions.handleFileAndWorkspaceSavedState(name)
}

const canopenPageOf = (store: OpenPLCStore): { kind: Kind; name: string } | null => {
  const { editor } = store.getState()
  const name = editor.meta.name
  if (editor.type === 'plc-remote-device' && read(store, 'master', name)) return { kind: 'master', name }
  if (editor.type === 'plc-server' && read(store, 'slave', name)) return { kind: 'slave', name }
  return null
}

/** Records a committed change of a CANopen master or slave and marks its page unsaved. */
export function recordCanopenChange(store: OpenPLCStore, kind: Kind, name: string, before: Config) {
  const after = read(store, kind, name)
  if (!after) return
  const map = historiesOf(store)
  const history = map.get(name)
  const steps = history?.kind === kind ? history.past : []
  map.set(name, { kind, past: [...steps, { before, after }].slice(-MAX_STEPS), future: [] })
  markChanged(store, kind, name, before)
}

/** Marks the active CANopen page unsaved, for typed text that has not been committed yet. */
export function markCanopenPageUnsaved(store: OpenPLCStore) {
  const page = canopenPageOf(store)
  const current = page && read(store, page.kind, page.name)
  if (page && current) markChanged(store, page.kind, page.name, current)
}

/**
 * Undo or Redo on the active CANopen page. False when another page is active.
 * Typed text in the focused field is reverted first; a history that no longer matches the project
 * (the device was replaced, renamed or reloaded) is dropped.
 */
export function canopenHistoryCommand(store: OpenPLCStore, command: 'undo' | 'redo'): boolean {
  const page = canopenPageOf(store)
  if (!page) return false
  if (revertCanopenDraft()) return true
  const map = historiesOf(store)
  const history = map.get(page.name)
  if (!history || history.kind !== page.kind) return true
  const [from, to] = command === 'undo' ? [history.past, history.future] : [history.future, history.past]
  const step = from.pop()
  if (!step) return true
  const current = read(store, page.kind, page.name)
  if (current !== step.after || !current) {
    map.delete(page.name)
    return true
  }
  if (!write(store, page.kind, page.name, step.before)) {
    from.push(step)
    return true
  }
  const now = read(store, page.kind, page.name)
  if (now) to.push({ before: current, after: now })
  markChanged(store, page.kind, page.name, current)
  return true
}

// Clean states are written only by `markChanged`, with the shape `cleanStateOf` gives them.
const isMasterCleanState = (value: object): value is { canopenConfig: CanopenConfig } =>
  'canopenConfig' in value && typeof value.canopenConfig === 'object' && value.canopenConfig !== null
const isSlaveCleanState = (value: object): value is { canopenSlaveConfig: CanopenSlaveConfig } =>
  'canopenSlaveConfig' in value && typeof value.canopenSlaveConfig === 'object' && value.canopenSlaveConfig !== null

/** Don't Save for a CANopen master or slave: puts back the last saved settings. Null for other files. */
export function discardCanopenChanges(store: OpenPLCStore, name: string): { success: boolean } | null {
  const file = store.getState().files[name]
  const clean: unknown = file?.cleanState
  if (typeof clean !== 'object' || clean === null) return null
  let ok: boolean
  if (file?.type === 'remote-device' && isMasterCleanState(clean))
    ok = write(store, 'master', name, clean.canopenConfig)
  else if (file?.type === 'server' && isSlaveCleanState(clean))
    ok = write(store, 'slave', name, clean.canopenSlaveConfig)
  else return null
  if (ok) historiesOf(store).delete(name)
  return { success: ok }
}
