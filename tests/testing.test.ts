import { test, expect } from 'bun:test'
import { createVoiceMock, createActivityMock } from '@voxkit/testing'
import { createLiveCaptions } from '@voxkit/captions'

test('mock replays timed batches through the real client and captions', async () => {
  const mock = createVoiceMock({ cached: false })
  expect(await mock.client.model.check()).toBe(false)
  expect(await mock.client.model.download()).toBe(true)
  const captions = createLiveCaptions(mock.client)
  captions.connect()
  await mock.replay([
    { type: 'start' }, { type: 'partial', text: 'hel', afterMs: 50 },
    { type: 'speak', text: 'hello', words: [{ start: 0, end: 1, text: 'hello' }] },
    { type: 'speak', text: 'world', afterMs: 100 }, { type: 'stop' },
  ])
  expect(mock.client.getSnapshot().text).toBe('hello world')
  expect(captions.getSnapshot().cues[0]?.text).toBe('hello')
  expect(mock.now()).toBe(150)
  expect(() => mock.speak('late')).toThrow()
  captions.dispose()
})

test('mock errors allow retry and do not leak between sessions', async () => {
  const mock = createVoiceMock()
  mock.failNextStart()
  await expect(mock.client.start()).rejects.toThrow('Permission denied')
  await mock.replay([{ type: 'start' }, { type: 'error', error: Error('lost') }])
  expect(mock.client.getSnapshot().error?.message).toBe('lost')
  await mock.replay([{ type: 'start' }, { type: 'stop' }])
  expect(mock.client.getSnapshot().error).toBeNull()
})

test('classified activity runs on frame time', async () => {
  const mock = createActivityMock()
  await mock.activity.start()
  mock.speech(100)
  expect(mock.activity.getSnapshot().speaking).toBe(true)
  mock.silence(400)
  expect(mock.activity.getSnapshot().segment).toEqual({ start: 0, end: 100 })
  await mock.activity.dispose()
})
