import { store } from './store.js'
import { VoiceError, voiceError } from './errors.js'
import { deadlines, checkLimits, type SessionOptions } from './policy.js'

export { VoiceError, voiceError, type VoiceErrorCode } from './errors.js'
export type { SessionOptions } from './policy.js'

export interface TimedWord {
  readonly text: string
  readonly start: number
  readonly end: number
  readonly join?: boolean
}

export interface VoiceState {
  readonly status: 'idle' | 'starting' | 'listening' | 'paused' | 'stopping' | 'error'
  /** Latest committed batch and replaceable draft, in seconds. */
  readonly words: readonly TimedWord[]
  readonly draft: readonly TimedWord[]
  readonly text: string
  readonly partial: string
  readonly error: VoiceError | null
}

export interface ModelState {
  readonly status: 'unknown' | 'checking' | 'missing' | 'downloading' | 'cached' | 'error'
  readonly progress: number
  readonly error: VoiceError | null
}

export interface Session {
  setPaused?(paused: boolean): void
  start(): Promise<void>
  /** Flush final text and release capture, including after a failed start. */
  stop(): Promise<void>
}

export interface VoiceEvents {
  microphone?: MediaTrackConstraints
  stream?: MediaStream
  activity?(speaking: boolean): void
  signal: AbortSignal
  partial(text: string, words?: readonly TimedWord[]): void
  /** Complete committed transcript for this session. */
  final(text: string, words?: readonly TimedWord[]): void
  error(reason: Error): void
}

export interface VoiceAdapter {
  open(events: VoiceEvents): Promise<Session>
  cached(): Promise<boolean>
  download(signal: AbortSignal, progress: (amount: number) => void): Promise<void>
}

export interface SnapshotStore<S> {
  getSnapshot(): S
  getServerSnapshot(): S
  subscribe(listener: () => void): () => void
}

export interface VoiceModel extends SnapshotStore<ModelState> {
  check(): Promise<boolean>
  download(): Promise<boolean>
  cancel(): void
}

export interface Voice extends SnapshotStore<VoiceState> {
  start(options?: SessionOptions): Promise<void>
  stop(): Promise<void>
  cancel(): Promise<void>
  toggle(): Promise<void>
  pause(): Promise<void>
  resume(): Promise<void>
  model: VoiceModel
  fail(reason: unknown): void
  dispose(): Promise<void>
}

function createModel(adapter: VoiceAdapter): VoiceModel {
  const { update, ...state } = store<ModelState>({ status: 'unknown', progress: 0, error: null })
  let pending: Promise<boolean> | undefined
  let controller: AbortController | undefined
  function run(download: boolean): Promise<boolean> {
    if (pending) {
      if (download && state.getSnapshot().status === 'checking')
        return pending.then(found => found || run(true))
      return pending
    }
    const current = new AbortController()
    controller = current
    const { signal } = current
    pending = Promise.resolve().then(async () => {
      try {
        signal.throwIfAborted()
        if (download) await adapter.download(signal, progress => {
          if (controller === current && !signal.aborted) update({ progress })
        })
        const found = download || await adapter.cached()
        signal.throwIfAborted()
        update({ status: found ? 'cached' : 'missing', progress: Number(found) })
        return found
      } catch (reason) {
        if (signal.aborted) {
          update({ status: 'unknown', progress: 0 })
          return false
        }
        const error = voiceError(reason, 'model-download-failed')
        update({ status: 'error', error })
        throw error
      } finally {
        controller = pending = undefined
      }
    })
    update({ status: download ? 'downloading' : 'checking', progress: 0, error: null })
    return pending
  }
  return { ...state, check: () => run(false), download: () => run(true), cancel: () => controller?.abort() }
}

const initial: VoiceState = { words: [], draft: [], status: 'idle', text: '', partial: '', error: null }

export interface VoiceOptions {
  session?: SessionOptions
  microphone?: MediaTrackConstraints
}

export function createVoice(adapter: VoiceAdapter, options: VoiceOptions = {}): Voice {
  const { update, ...state } = store(initial)
  const model = createModel(adapter)
  let current: AbortController | undefined
  let session: Session | undefined
  let starting: Promise<void> | undefined
  let stopping: Promise<void> | undefined
  let timers: ReturnType<typeof deadlines> | undefined
  let discard = false
  let interrupt: (() => void) | undefined

  function stop(): Promise<void> {
    if (stopping) return stopping
    if (!current) return Promise.resolve()
    const ready = starting
    timers?.pause()
    stopping = Promise.resolve().then(async () => {
      try {
        await ready?.catch(() => {})
        await session?.stop()
      } catch (reason) {
        const error = voiceError(reason)
        update({ error })
        throw error
      } finally {
        current = session = starting = stopping = timers = undefined
        update({ status: state.getSnapshot().error ? 'error' : 'idle', partial: '', draft: [] })
      }
    })
    current.abort()
    update({ status: 'stopping' })
    return stopping
  }

  function cancel() {
    discard = true
    interrupt?.()
    return stop()
  }

  function start(overrides?: SessionOptions): Promise<void> {
    if (stopping) return Promise.reject(new VoiceError('busy', 'Wait for stop() before starting again'))
    if (starting) return starting
    const config = { ...options.session, ...overrides }
    try { checkLimits(config) } catch (error) { return Promise.reject(error) }
    if (config.signal?.aborted) return Promise.reject(new VoiceError('cancelled', 'Start cancelled'))
    const owner = new AbortController()
    current = owner
    discard = false
    const { signal } = owner
    const finish = () => { if (!signal.aborted) void stop().catch(() => {}) }
    const abort = () => { if (!signal.aborted) void cancel().catch(() => {}) }
    config.signal?.addEventListener('abort', abort, { once: true, signal })
    const clock = timers = deadlines(config, finish, () => {
      if (!signal.aborted) {
        interrupt?.()
        fail(new VoiceError('timeout', 'Voice session startup timed out'))
      }
    })
    const events: VoiceEvents = {
      signal,
      ...(options.microphone && { microphone: options.microphone }),
      activity(speaking) { if (!signal.aborted) clock.activity(speaking) },
      partial(partial, draft = []) {
        if (signal.aborted || state.getSnapshot().status === 'paused') return
        if (partial && config.autoStopAfterSilence) clock.activity()
        update({ partial, draft })
      },
      final(text, words = []) {
        if (current !== owner || discard) return
        if (config.autoStopAfterSilence) clock.activity()
        update({ text, words, partial: '', draft: [] })
        if (text && config.continuous === false) finish()
      },
      error(error) { if (!signal.aborted) fail(error) },
    }
    const interrupted = new Promise<void>(resolve => { interrupt = resolve })
    const startup = Promise.resolve().then(async () => {
      try {
        if (signal.aborted) return
        const opened = await adapter.open(events)
        if (signal.aborted) { await opened.stop(); return }
        try { await opened.start() } catch (reason) {
          try { await opened.stop() } catch { /* preserve startup error */ }
          throw reason
        }
        if (signal.aborted) { await opened.stop(); return }
        session = opened
        clock.resume()
        update({ status: 'listening' })
        if (!signal.aborted) void model.check().catch(() => {})
      } catch (reason) {
        if (signal.aborted) return
        clock.pause()
        owner.abort()
        current = session = starting = timers = interrupt = undefined
        const error = voiceError(reason)
        update({ status: 'error', error, partial: '', draft: [] })
        throw error
      }
    })
    starting = Promise.race([startup, interrupted]).then(() => {
      if (current === owner) interrupt = undefined
      const error = state.getSnapshot().error
      if (current === owner && error?.code === 'timeout') throw error
    })
    update({ ...initial, status: 'starting' })
    return starting
  }

  async function setPaused(paused: boolean) {
    if (state.getSnapshot().status !== (paused ? 'listening' : 'paused')) return
    if (!session?.setPaused) throw new VoiceError('unsupported-operation', 'This adapter cannot pause capture')
    try { session.setPaused(paused) } catch (reason) { throw voiceError(reason) }
    if (paused) timers?.pause()
    else timers?.resume()
    update({ status: paused ? 'paused' : 'listening' })
  }

  function fail(reason: unknown) {
    if (!current || stopping) return
    update({ error: voiceError(reason) })
    void stop().catch(() => {})
  }

  return {
    ...state, model, start, stop, cancel, fail,
    pause: () => setPaused(true), resume: () => setPaused(false),
    toggle: () => current ? stop() : start(),
    dispose() { model.cancel(); return state.getSnapshot().status === 'starting' ? cancel() : stop() },
  }
}

export type { Interaction } from './interaction.js'
export { createPushToTalk, type TalkControl } from './hold.js'
