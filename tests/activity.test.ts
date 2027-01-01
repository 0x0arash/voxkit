import { test, expect } from 'bun:test'
import { createVoiceActivity, type ActivityAdapter } from '../src/activity.js'

test('reject short noise, bridge pauses, flush once and ignore stale frames', async () => {
  let events!: Parameters<ActivityAdapter['open']>[0]
  const calls: number[] = []
  let closed = 0
  const activity = createVoiceActivity({
    async open(e) { events = e; return () => { closed++ } },
  }, {
    minSpeechMs: 40, silenceMs: 40,
    onSpeechStart: start => calls.push(start),
    onSpeechEnd: segment => calls.push(segment.end),
  })
  await Promise.all([activity.start(), activity.start()])
  const feed = (voice: boolean) => events.frame({ voice, level: voice ? 0.5 : 0, duration: 20 })
  for (const v of [true,false,true,true,false,true,false,false]) feed(v)
  expect(calls).toEqual([40,120])
  expect(activity.getSnapshot().speaking).toBe(false)
  feed(true)
  feed(true)
  await Promise.all([activity.stop(), activity.dispose()])
  feed(true)
  expect(closed).toBe(1)
  expect(calls).toEqual([40,120,160,200])
})

test('cancellation during open closes late resources and retry handles failure', async () => {
  let closed = false
  let fail = false
  const activity = createVoiceActivity({
    async open() {
      if (fail) throw Error('denied')
      return () => { closed = true }
    },
  })
  const pending = activity.start()
  await Promise.resolve()
  await activity.stop()
  await pending
  expect(closed).toBe(true)
  fail = true
  await expect(activity.start()).rejects.toThrow('denied')
  expect(activity.getSnapshot().status).toBe('error')
})
