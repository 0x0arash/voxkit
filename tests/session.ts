import { createVoice, type VoiceAdapter } from '../src/index.js'

export function session(flush = '') {
  let events!: Parameters<VoiceAdapter['open']>[0]
  const client = createVoice({
    async cached() { return true },
    async download() {},
    async open(sink) {
      events = sink
      return { async start() {}, async stop() { if (flush) sink.final(flush) } }
    },
  })
  return { client, final: (...args: Parameters<typeof events.final>) => events.final(...args), partial: (...args: Parameters<typeof events.partial>) => events.partial(...args) }
}
