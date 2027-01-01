import { createVoice, type VoiceAdapter, type TimedWord } from '@voxkit/core'
import { createVoiceActivity, type ActivityAdapter, type ActivityOptions } from '@voxkit/activity'

export type VoiceStep = (
  | { type: 'start' | 'stop' | 'cancel' | 'pause' | 'resume' }
  | { type: 'partial' | 'final' | 'speak', text: string, words?: readonly TimedWord[] }
  | { type: 'error', error: Error }
) & { afterMs?: number }

export interface MockOptions {
  cached?: boolean
  flush?: string
  download?: VoiceAdapter['download']
}

/** Uses the real client lifecycle. final replaces the transcript, speak appends a phrase. */
export function createVoiceMock(options: MockOptions = {}) {
  let cached = options.cached ?? true
  let failure: Error | undefined
  let live: Parameters<VoiceAdapter['open']>[0] | undefined
  let text = ''
  let elapsed = 0
  const adapter: VoiceAdapter = {
    async cached() { return cached },
    async download(signal, report) {
      if (options.download) await options.download(signal, report)
      else for (const p of [0, 0.5, 1]) {
        signal.throwIfAborted()
        report(p)
        await Promise.resolve()
      }
      signal.throwIfAborted()
      cached = true
    },
    async open(events) {
      if (failure) {
        const error = failure
        failure = undefined
        throw error
      }
      return {
        async start() {
          if (live) throw new Error('Voice mock already in use')
          live = events
          text = ''
        },
        setPaused() { /* Mock sessions have no physical input to mute. */ },
        async stop() {
          if (live !== events) return
          live = undefined
          if (options.flush) events.final(options.flush)
        },
      }
    },
  }
  const client = createVoice(adapter)
  function sink() {
    if (!live || live.signal.aborted) throw new Error('Start the mock session before emitting speech')
    return live
  }
  function final(value: string, words?: readonly TimedWord[]) {
    if (client.getSnapshot().status === 'paused') return
    const events = sink()
    text = value
    events.final(value, words)
  }
  function speak(value: string, words?: readonly TimedWord[]) {
    final(text + (text && !words?.[0]?.join ? ' ' : '') + value, words)
  }
  function partial(value: string, words?: readonly TimedWord[]) { sink().partial(value, words) }
  function error(reason: Error) { sink().error(reason) }
  function advance(ms: number) {
    if (!Number.isFinite(ms) || ms < 0) throw new RangeError('Expected a non-negative delay')
    elapsed += ms
  }
  async function replay(steps: readonly VoiceStep[], wait?: (ms: number) => Promise<void>) {
    for (const step of steps) {
      const delay = step.afterMs ?? 0
      advance(delay)
      if (delay && wait) await wait(delay)
      switch (step.type) {
        case 'start': await client.start(); break
        case 'cancel': case 'pause': case 'resume': case 'stop': await client[step.type](); break
        case 'partial': partial(step.text, step.words); break
        case 'final': final(step.text, step.words); break
        case 'speak': speak(step.text, step.words); break
        case 'error': error(step.error); await client.stop(); break
      }
    }
  }
  return {
    client, adapter, final, speak, partial, error, replay, advance, now: () => elapsed,
    failNextStart(reason = new DOMException('Permission denied', 'NotAllowedError')) { failure = reason },
  }
}

/** Emit classified frames without an audio device, browser or WASM. */
export function createActivityMock(options?: ActivityOptions) {
  let sink: Parameters<ActivityAdapter['open']>[0] | undefined
  const adapter: ActivityAdapter = {
    async open(events) {
      if (sink) throw new Error('Activity mock already in use')
      sink = events
      return () => { sink = undefined }
    },
  }
  function feed(voice: boolean, ms: number, level: number) {
    if (!sink || sink.signal.aborted) throw new Error('Start the activity mock first')
    if (!Number.isSafeInteger(ms) || ms < 0 || !(level >= 0 && level <= 1))
      throw new RangeError('Expected integer milliseconds and level in [0, 1]')
    for (let left = ms; left > 0 && !sink.signal.aborted; left -= 20)
      sink.frame({ voice, duration: Math.min(20, left), level })
  }
  return {
    adapter, activity: createVoiceActivity(adapter, options),
    speech: (ms: number, level = 0.5) => feed(true, ms, level),
    silence: (ms: number) => feed(false, ms, 0),
  }
}
