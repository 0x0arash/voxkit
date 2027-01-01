import { expect, test } from 'bun:test'
import { createVoiceSearch } from '../src/search.js'
import { session } from './session.js'

test('preview is debounced and stale signals are aborted', async () => {
  const { client, partial, final } = session()
  const calls: string[] = []
  const signals: AbortSignal[] = []
  const search = createVoiceSearch(client, {
    debounce: 1,
    onPreview(q, signal) { calls.push('draft ' + q); signals.push(signal) },
    onSearch(q, signal) { calls.push(q); signals.push(signal) },
  })
  await search.start()
  partial('a')
  partial('a b')
  await Bun.sleep(15)
  final('a b')
  final('a b')
  expect(signals[0]?.aborted).toBe(true)
  partial('c')
  final('a b c')
  expect(signals[1]?.aborted).toBe(true)
  await search.stop()
  await Bun.sleep(15)
  expect(calls).toEqual(['draft a b', 'a b', 'a b c'])
  expect(signals[2]?.aborted).toBe(false)
  await search.dispose()
  expect(signals[2]?.aborted).toBe(true)
})

test('unmount cancels pending preview and ignores final flush', async () => {
  const { client, partial } = session('flush')
  const calls: string[] = []
  const search = createVoiceSearch(client, {
    debounce: 2,
    onPreview: q => calls.push(q),
    onSearch: q => calls.push(q),
  })
  await search.start()
  partial('draft')
  await search.dispose()
  await Bun.sleep(15)
  expect(calls).toEqual([])
})
