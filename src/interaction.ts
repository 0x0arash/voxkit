import type { Voice, VoiceState } from './index.js'

export interface Interaction {
  start(): Promise<void>
  stop(): Promise<void>
  dispose(): Promise<void>
  isActive(): boolean
}

interface Sink {
  update(state: VoiceState, delta: string): void
  close?(): void
}

// The client enters "starting" synchronously. It is the single authority
// for exclusive ownership, including sessions started outside this module.
export function interaction(client: Voice, open: () => Sink): Interaction {
  let detach: (() => void) | undefined
  return {
    isActive: () => {
      const { status } = client.getSnapshot()
      return !!detach && status !== 'idle' && status !== 'error'
    },
    async start() {
      const { status } = client.getSnapshot()
      if (detach && status !== 'stopping') return client.start()
      if (status !== 'idle' && status !== 'error')
        throw new Error('Voice client is busy. Await stop() before switching modes.')
      const sink = open()
      let previous = ''
      const unsubscribe = client.subscribe(() => {
        const state = client.getSnapshot()
        if (state.status === 'idle' || state.status === 'error') {
          detach?.()
          return
        }
        // Only newly committed words should trigger side effects.
        const delta = state.text.startsWith(previous) ? state.text.slice(previous.length) : ''
        previous = state.text
        try {
          sink.update(state, delta)
        } catch (reason) {
          // Never let application callbacks interrupt engine cleanup.
          detach?.()
          void client.stop().catch(() => {})
          queueMicrotask(() => { throw reason })
        }
      })
      detach = () => {
        detach = undefined
        unsubscribe()
        sink.close?.()
      }
      await client.start()
    },
    stop: () => detach ? client.stop() : Promise.resolve(),
    dispose() {
      if (!detach) return Promise.resolve()
      detach()
      return client.stop()
    },
  }
}
