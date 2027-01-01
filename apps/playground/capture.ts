import { createVoice, type SessionOptions, type VoiceAdapter } from '@voxkit/core'
import { createVoiceActivity } from '@voxkit/activity'
import { createMicrophone, withMicrophone } from '@voxkit/microphone'
import { tinyasr, type Language } from '@voxkit/tinyasr'
import { webRTCActivity } from '@voxkit/webrtc'

export function createCapture(language: Language) {
  const microphone = createMicrophone({
    echoCancellation: true, noiseSuppression: true, autoGainControl: true,
  })
  const settings: SessionOptions = { startupTimeout: 120000 }
  let stream: MediaStream | undefined
  const activity = createVoiceActivity({
    open(events) {
      if (!stream) throw Error('Microphone unavailable')
      return webRTCActivity({ stream }).open(events)
    },
  })
  const engine = tinyasr({ language })
  const capture = withMicrophone(microphone, {
    ...engine,
    async open(events) {
      const session = await engine.open(events)
      let speaking = false
      const off = activity.subscribe(() => {
        const next = activity.getSnapshot().speaking
        if (next === speaking) return
        speaking = next
        events.activity?.(next)
      })
      return {
        async start() {
          await session.start()
          if (!events.signal.aborted) {
            stream = events.stream
            void activity.start().catch(() => {})
          }
        },
        async stop() {
          off()
          try { await session.stop() } finally {
            if (stream === events.stream) {
              stream = undefined
              await activity.stop().catch(() => {})
            }
          }
        },
      }
    },
  })
  const adapter: VoiceAdapter = {
    ...capture,
    async open(events) {
      const { signal } = events
      signal.addEventListener('abort', client.model.cancel, { once: true })
      try {
        if (!await client.model.download()) throw Error('Download cancelled')
        signal.throwIfAborted()
        return capture.open(events)
      } finally {
        signal.removeEventListener('abort', client.model.cancel)
      }
    },
  }
  const client = createVoice(adapter, { session: settings })
  return { client, activity, microphone, settings }
}
