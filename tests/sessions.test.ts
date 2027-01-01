import { createVoiceMock } from '@voxkit/testing'
import { expect, test } from 'bun:test'
import { createPushToTalk, createVoice, voiceError, type VoiceAdapter, type VoiceEvents } from '@voxkit/core'

function setup() {
  let events: VoiceEvents
  const pauses: boolean[] = []
  const adapter: VoiceAdapter = {
    async cached() { return true }, async download() {},
    async open(e) {
      events = e
      return {
        async start() {}, setPaused(p) { pauses.push(p) },
        async stop() { events.final('flushed') },
      }
    },
  }
  return { adapter, pauses, events: () => events, voice: createVoice(adapter) }
}

test('pause freezes duration, toggle flushes, cancel discards pending speech', async () => {
  const { voice, pauses, events } = setup()
  await voice.start({ maxDuration: 30 })
  await voice.pause()
  events().partial('ignored')
  await Bun.sleep(50)
  expect(voice.getSnapshot().status).toBe('paused')
  expect(voice.getSnapshot().partial).toBe('')
  await voice.resume()
  expect(pauses).toEqual([true, false])
  await Bun.sleep(55)
  expect(voice.getSnapshot().text).toBe('flushed')
  await voice.toggle()
  events().final('keep')
  await voice.cancel()
  expect(voice.getSnapshot().text).toBe('keep')
  await voice.toggle()
  await voice.toggle()
  expect(voice.getSnapshot().status).toBe('idle')
})

test('silence, single utterance and external cancellation stop the session', async () => {
  const { voice, events } = setup()
  await voice.start({ autoStopAfterSilence: 15 })
  events().activity?.(true)
  events().partial('still speaking')
  await Bun.sleep(35)
  expect(voice.getSnapshot().status).toBe('listening')
  events().activity?.(false)
  await Bun.sleep(35)
  expect(voice.getSnapshot().status).toBe('idle')
  await voice.start({ continuous: false })
  events().final('one')
  expect(voice.getSnapshot().status).toBe('stopping')
  await voice.stop()
  const controller = new AbortController()
  await voice.start({ signal: controller.signal })
  controller.abort()
  await voice.stop()
  expect(voice.getSnapshot().text).toBe('')
})

test('permission prompt can time out and a late session is released', async () => {
  const { adapter } = setup()
  let closed = 0
  const voice = createVoice({ ...adapter, async open() {
    await Bun.sleep(60)
    return { async start() {}, async stop() { closed++ } }
  } })
  await expect(voice.start({ startupTimeout: 10 })).rejects.toMatchObject({ code: 'timeout' })
  await voice.stop()
  expect(voice.getSnapshot().error?.code).toBe('timeout')
  await Bun.sleep(80)
  expect(closed).toBe(1)
  expect(voiceError(new DOMException('denied', 'NotAllowedError')).code).toBe('permission-denied')
  await expect(voice.start({ maxDuration: -2 })).rejects.toThrow()
})

test('push to talk ignores repeats and releases once', () => {
  let starts = 0, stops = 0
  const { bind } = createPushToTalk({ async start() { starts++ }, async stop() { stops++ } })
  const key = { key: ' ', repeat: false, preventDefault() {} }
  bind.onKeyDown(key)
  bind.onKeyDown({ ...key, repeat: true })
  bind.onBlur()
  bind.onKeyUp(key)
  bind.onPointerDown({ pointerId: 1, button: 0, currentTarget: { setPointerCapture() {} } })
  bind.onPointerCancel({ pointerId: 2 })
  expect(stops).toBe(1)
  bind.onLostPointerCapture({ pointerId: 1 })
  expect([starts, stops]).toEqual([2, 2])
})

test('mock replay drops speech received while paused', async () => {
  const mock = createVoiceMock({ flush: 'pending' })
  await mock.replay([
    { type: 'start' }, { type: 'speak', text: 'keep' }, { type: 'pause' },
    { type: 'speak', text: 'drop' }, { type: 'resume' }, { type: 'speak', text: 'this' }, { type: 'cancel' },
  ])
  expect(mock.client.getSnapshot().text).toBe('keep this')
})

test('an unsupported pause rejects without ending capture', async () => {
  const { adapter } = setup()
  const voice = createVoice({ ...adapter, async open() { return { async start() {}, async stop() {} } } })
  await voice.start()
  await expect(voice.pause()).rejects.toMatchObject({ code: 'unsupported-operation' })
  expect(voice.getSnapshot().status).toBe('listening')
  await voice.dispose()
})
