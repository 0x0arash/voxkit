import { test, expect } from 'bun:test'
import { createVoice, type VoiceAdapter } from '@voxkit/core'
import { languages, tinyasr } from '@voxkit/tinyasr'
import { languages as supported } from 'tinyasr-web'

function fixture() {
  const events: Parameters<VoiceAdapter['open']>[0][] = []
  let closed = 0
  const adapter: VoiceAdapter = {
    async cached() { return false },
    async download(_, report) { report(0.5) },
    async open(e) {
      events.push(e)
      return { async start() {}, async stop() { closed++; e.final('flushed') } }
    },
  }
  return { events, adapter, client: createVoice(adapter), closed: () => closed }
}

test('one session, flush on stop, no stale updates after restart', async () => {
  const { client, events, closed } = fixture()
  await Promise.all([client.start(), client.start()])
  expect(events).toHaveLength(1)
  const first = events[0]!
  first.partial('draft')
  expect(client.getSnapshot().partial).toBe('draft')
  await Promise.all([client.stop(), client.stop()])
  expect(closed()).toBe(1)
  expect(client.getSnapshot().text).toBe('flushed')
  await client.start()
  first.final('stale')
  expect(client.getSnapshot().text).toBe('')
  await client.dispose()
})

test('dispose during async open releases late session', async () => {
  const { client, closed } = fixture()
  const start = client.start()
  await Promise.resolve()
  await client.dispose()
  await start
  expect(closed()).toBe(1)
  expect(client.getSnapshot().status).toBe('idle')
})

test('startup failures can be retried, runtime failure releases session', async () => {
  const { client, events, adapter, closed } = fixture()
  const open = adapter.open
  adapter.open = async () => { throw Error('denied') }
  await expect(client.start()).rejects.toThrow('denied')
  expect(client.getSnapshot().status).toBe('error')
  adapter.open = open
  await client.start()
  events[0]!.error(Error('lost'))
  await client.stop()
  expect(closed()).toBe(1)
  expect(client.getSnapshot().error?.message).toBe('lost')
})

test('model cache, progress, deduplication, cancellation', async () => {
  const { client: { model } } = fixture()
  const values: number[] = []
  const unsubscribe = model.subscribe(() => values.push(model.getSnapshot().progress))
  const check = model.check()
  const download = model.download()
  expect(await check).toBe(false)
  expect(await download).toBe(true)
  expect(values).toContain(0.5)
  expect(model.getSnapshot().progress).toBe(1)
  unsubscribe()
  const a = model.download()
  expect(model.download()).toBe(a)
  model.cancel()
  expect(await a).toBe(false)
})

test('language union matches engine, invalid tags fail type checking', () => {
  expect(supported()).toEqual([...languages])
  // @ts-expect-error unsupported language
  tinyasr({ language: 'invalid' })
})

test('stop during failed startup releases the session exactly once', async () => {
  let closeCount = 0
  let closing!: () => void
  const ready = new Promise<void>(resolve => { closing = resolve })
  const client = createVoice({
    async cached() { return true },
    async download() {},
    async open() {
      return {
        async start() { throw Error('start failed') },
        async stop() { closeCount++; closing(); await Bun.sleep(2) },
      }
    },
  })
  const starting = client.start()
  await ready
  await Promise.all([client.stop(), starting])
  expect(closeCount).toBe(1)
})
