import { asError, store } from '@voxkit/core/store'

export interface ActivityFrame {
  /** Duration in milliseconds, normalized RMS level and classifier verdict. */
  duration: number
  level: number
  voice: boolean
}

export interface ActivityAdapter {
  open(events: {
    signal: AbortSignal
    frame(frame: ActivityFrame): void
    error(error: Error): void
  }): Promise<() => void | Promise<void>>
}

export interface SpeechSegment {
  readonly start: number
  readonly end: number
}

export interface ActivityOptions {
  minSpeechMs?: number
  silenceMs?: number
  levelIntervalMs?: number
  onSpeechStart?(start: number): void
  onSpeechEnd?(segment: SpeechSegment): void
}

export interface ActivityState {
  readonly status: 'idle' | 'starting' | 'listening' | 'stopping' | 'error'
  readonly speaking: boolean
  readonly level: number
  readonly segment: SpeechSegment | null
  readonly error: Error | null
}

export function createVoiceActivity(adapter: ActivityAdapter, options: ActivityOptions = {}) {
  const initial: ActivityState = { status: 'idle', speaking: false, level: 0, segment: null, error: null }
  const { update, ...state } = store(initial)
  let owner: AbortController | undefined
  let starting: Promise<void> | undefined
  let stopping: Promise<void> | undefined
  let close: (() => void | Promise<void>) | undefined
  let clock = 0, onset = 0, lastVoice = 0, reported = 0

  function finish() {
    if (!state.getSnapshot().speaking) return
    const segment = { start: onset, end: lastVoice }
    update({ speaking: false, segment })
    options.onSpeechEnd?.(segment)
  }

  function consume({ duration, level, voice }: ActivityFrame) {
    const before = clock
    clock += duration
    if (voice) {
      if (!state.getSnapshot().speaking && lastVoice !== before) onset = before
      lastVoice = clock
      if (!state.getSnapshot().speaking && clock - onset >= (options.minSpeechMs ?? 80)) {
        update({ speaking: true, level })
        options.onSpeechStart?.(onset)
      }
    } else if (clock - lastVoice >= (options.silenceMs ?? 400)) finish()
    if (clock - reported >= (options.levelIntervalMs ?? 80)) {
      reported = clock
      if (level !== state.getSnapshot().level) update({ level })
    }
  }

  function stop(): Promise<void> {
    if (stopping) return stopping
    if (!owner) return Promise.resolve()
    stopping = Promise.resolve().then(async () => {
      try {
        await starting?.catch(() => {})
        try { await close?.() } finally { finish() }
      } catch (reason) {
        update({ error: asError(reason) })
        throw reason
      } finally {
        owner = starting = stopping = close = undefined
        update({ status: state.getSnapshot().error ? 'error' : 'idle', level: 0 })
      }
    })
    owner.abort()
    update({ status: 'stopping' })
    return stopping
  }

  function start(): Promise<void> {
    if (stopping) return Promise.reject(new Error('Await stop() before restarting'))
    if (starting) return starting
    const { signal } = owner = new AbortController()
    clock = onset = lastVoice = reported = 0
    function error(reason: Error) {
      if (signal.aborted) return
      update({ error: reason })
      void stop().catch(() => {})
    }
    starting = Promise.resolve().then(async () => {
      if (signal.aborted) return
      try {
        close = await adapter.open({
          signal, error,
          frame(value) {
            if (signal.aborted) return
            try { consume(value) } catch (reason) { error(asError(reason)) }
          },
        })
        if (!signal.aborted) update({ status: 'listening' })
      } catch (reason) {
        if (signal.aborted) return
        owner?.abort()
        owner = starting = undefined
        update({ ...initial, status: 'error', error: asError(reason) })
        throw reason
      }
    })
    update({ ...initial, status: 'starting' })
    return starting
  }

  return { ...state, start, stop, dispose: stop }
}

export type VoiceActivity = ReturnType<typeof createVoiceActivity>
