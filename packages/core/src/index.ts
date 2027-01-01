import { store, asError } from './store.js'

export interface TimedWord {
  readonly text: string
  readonly start: number
  readonly end: number
  readonly join?: boolean
}

export interface VoiceState {
  readonly status: 'idle' | 'starting' | 'listening' | 'stopping' | 'error'
  /** Latest committed batch and replaceable draft, in seconds. */
  readonly words: readonly TimedWord[]
  readonly draft: readonly TimedWord[]
  readonly text: string
  readonly partial: string
  readonly error: Error | null
}

export interface ModelState {
  readonly status: 'unknown' | 'checking' | 'missing' | 'downloading' | 'cached' | 'error'
  readonly progress: number
  readonly error: Error | null
}

export interface Session {
  start(): Promise<void>
  /** Flush final text and release capture, including after a failed start. */
  stop(): Promise<void>
}

export interface VoiceEvents {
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

export interface Voice extends SnapshotStore<VoiceState>, Session {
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
        update({ status: 'error', error: asError(reason) })
        throw reason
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

export function createVoice(adapter: VoiceAdapter): Voice {
  const { update, ...state } = store(initial)
  const model = createModel(adapter)
  let current: AbortController | undefined
  let session: Session | undefined
  let starting: Promise<void> | undefined
  let stopping: Promise<void> | undefined

  function stop(): Promise<void> {
    if (stopping) return stopping
    if (!current) return Promise.resolve()
    const ready = starting
    stopping = Promise.resolve().then(async () => {
      try {
        await ready?.catch(() => {})
        await session?.stop()
      } catch (reason) {
        update({ error: asError(reason) })
        throw reason
      } finally {
        current = session = starting = stopping = undefined
        update({ status: state.getSnapshot().error ? 'error' : 'idle', partial: '', draft: [] })
      }
    })
    current.abort()
    update({ status: 'stopping' })
    return stopping
  }

  function start(): Promise<void> {
    if (stopping) return Promise.reject(new Error('Wait for stop() before starting again'))
    if (starting) return starting
    const owner = new AbortController()
    current = owner
    const { signal } = owner
    starting = Promise.resolve().then(async () => {
      try {
        if (signal.aborted) return
        session = await adapter.open({
          signal,
          partial: (partial, draft = []) => { if (!signal.aborted) update({ partial, draft }) },
          final: (text, words = []) => { if (current === owner) update({ text, words, partial: '', draft: [] }) },
          error(error) {
            if (!signal.aborted) fail(error)
          },
        })
        if (signal.aborted) return
        await session.start()
        if (!signal.aborted) {
          update({ status: 'listening' })
          if (!signal.aborted) void model.check().catch(() => {})
        }
      } catch (reason) {
        if (signal.aborted) return
        // Transfer ownership before awaiting cleanup so a concurrent stop cannot release twice.
        const failed = session
        session = undefined
        try { await failed?.stop() } catch { /* preserve startup error */ }
        if (!signal.aborted) {
          owner.abort()
          current = session = starting = undefined
          update({ status: 'error', error: asError(reason), partial: '', draft: [] })
          throw reason
        }
      }
    })
    update({ ...initial, status: 'starting' })
    return starting
  }

  function fail(reason: unknown) {
    if (!current) return
    update({ error: asError(reason) })
    void stop().catch(() => {})
  }

  return { ...state, model, start, stop, fail, dispose() { model.cancel(); return stop() } }
}

export type { Interaction } from './interaction.js'
