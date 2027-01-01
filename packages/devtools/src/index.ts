import type { Voice, VoiceState, ModelState } from '@voxkit/core'
import { store } from '@voxkit/core/store'
import type { VoiceActivity, ActivityState } from '@voxkit/activity'

export type EventKind = 'session' | 'model' | 'partial' | 'final' | 'error' | 'activity' | 'command'
export interface Diagnostic {
  readonly kind: EventKind
  readonly at: number
  readonly detail: string
}

export interface InspectorState {
  readonly events: readonly Diagnostic[]
  readonly status: VoiceState['status']
  readonly model: ModelState['status']
  readonly progress: number
  readonly activity: ActivityState['status'] | undefined
  readonly speaking: boolean
  readonly level: number
  readonly startupMs: number | null
  readonly firstPartialMs: number | null
  readonly firstFinalMs: number | null
  readonly paused: boolean
}

export interface InspectorOptions {
  activity?: VoiceActivity
  limit?: number
  includeText?: boolean
  now?: () => number
}

/** Passive external store. No audio, network access, polling or persistent storage. */
export function createVoiceInspector(client: Voice, options: InspectorOptions = {}) {
  const { activity, limit = 80, includeText = false, now = () => performance.now() } = options
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('Expected a positive event limit')
  let voice = client.getSnapshot()
  let model = client.model.getSnapshot()
  let audio = activity?.getSnapshot()
  let start: number | undefined
  let listening: number | undefined
  const times = { startupMs: null, firstPartialMs: null, firstFinalMs: null }
  function summary() {
    return {
      status: voice.status, model: model.status, progress: model.progress,
      activity: audio?.status, level: audio?.level ?? 0, speaking: audio?.speaking ?? false,
    }
  }
  const { update, ...state } = store<InspectorState>({
    ...summary(), ...times, events: [], paused: false,
  })
  let off: Array<() => void> | undefined
  const origin = now()
  function record(kind: EventKind, detail: string, patch: Partial<InspectorState> = {}) {
    const { events, paused } = state.getSnapshot()
    if (!off || paused) return
    const event = { kind, detail: detail.slice(0, 240), at: Math.max(0, now() - origin) }
    update({ ...summary(), ...patch, events: [...events.slice(Math.max(0, events.length - limit + 1)), event] })
  }
  function syncVoice() {
    const prev = voice
    voice = client.getSnapshot()
    const time = now()
    if (voice.status !== prev.status) {
      if (voice.status === 'starting') {
        start = time
        listening = undefined
        record('session', voice.status, times)
      } else if (voice.status === 'listening') {
        listening = time
        record('session', voice.status, { startupMs: start === undefined ? null : time - start })
      } else record('session', voice.status)
    }
    if (voice.error && voice.error !== prev.error)
      record('error', includeText ? voice.error.message : 'Session error')
    if (voice.text && voice.text !== prev.text) {
      const firstFinalMs = state.getSnapshot().firstFinalMs ?? (listening === undefined ? null : time - listening)
      record('final', includeText ? voice.text.slice(prev.text.length).trim() : 'Committed transcript', { firstFinalMs })
    }
    if (voice.partial && voice.partial !== prev.partial) {
      const firstPartialMs = state.getSnapshot().firstPartialMs ?? (listening === undefined ? null : time - listening)
      record('partial', includeText ? voice.partial : 'Draft transcript', { firstPartialMs })
    }
  }
  function syncModel() {
    const prev = model
    model = client.model.getSnapshot()
    if (prev.status !== model.status) record('model', model.status)
    else if (prev.progress !== model.progress && !state.getSnapshot().paused) update(summary())
  }
  function syncAudio() {
    const prev = audio
    audio = activity?.getSnapshot()
    if (!audio) return
    if (prev?.status !== audio.status) record('activity', audio.status)
    else if (prev?.speaking !== audio.speaking) record('activity', audio.speaking ? 'Speech' : 'Silence')
    else if (!state.getSnapshot().paused) update(summary())
  }
  function reset() {
    voice = client.getSnapshot()
    model = client.model.getSnapshot()
    audio = activity?.getSnapshot()
    start = listening = undefined
    update({ ...summary(), ...times, events: [], paused: false })
  }
  return {
    ...state,
    connect() {
      if (off) return
      off = [client.subscribe(syncVoice), client.model.subscribe(syncModel)]
      if (activity) off.push(activity.subscribe(syncAudio))
      reset()
    },
    dispose() {
      off?.forEach(fn => fn())
      off = undefined
    },
    command(pattern: string | undefined) {
      record('command', pattern === undefined ? 'No match' : 'Matched ' + pattern)
    },
    clear() { update({ events: [] }) },
    pause() { update({ paused: true }) },
    resume() { update({ ...summary(), paused: false }) },
  }
}

export type VoiceInspector = ReturnType<typeof createVoiceInspector>
export { mountDevtools } from './panel.js'
