import { createVoice, type Session } from '@voxkit/core'
import { createVoiceActivity } from '@voxkit/activity'
import { tinyasr, type Language } from '@voxkit/tinyasr'
import { webRTCActivity } from '@voxkit/webrtc'

export function createCapture(language: Language) {
  let stream: MediaStream | undefined
  const activity = createVoiceActivity({
    open(events) {
      if (!stream) throw Error('Microphone unavailable')
      return webRTCActivity({ stream }).open(events)
    },
  })
  async function release() {
    stream?.getTracks().forEach(track => track.stop())
    stream = undefined
    await activity.stop().catch(() => {})
  }
  const client = createVoice({
    ...tinyasr({ language }),
    async open(events): Promise<Session> {
      const { signal } = events
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error('Microphone access requires localhost or HTTPS.')
      signal.addEventListener('abort', client.model.cancel, { once: true })
      try {
        if (!await client.model.download()) throw Error('Download cancelled')
        signal.throwIfAborted()
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        signal.throwIfAborted()
        const mic = await tinyasr({ language, stream }).open(events)
        return {
          async start() {
            await mic.start()
            if (!signal.aborted) void activity.start().catch(() => {})
          },
          async stop() {
            try { await mic.stop() } finally { await release() }
          },
        }
      } catch (error) {
        await release()
        throw error
      } finally {
        signal.removeEventListener('abort', client.model.cancel)
      }
    },
  })
  return { client, activity }
}
