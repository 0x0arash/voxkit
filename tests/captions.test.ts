import { test, expect } from 'bun:test'
import { captionAt, createLiveCaptions, exportCaptions, segmentCaptions } from '../src/captions.js'
import { session } from './session.js'

const words = [
  { text: '你', start: 0, end: 0.4 },
  { text: '好', start: 0.4, end: 0.8, join: true },
  { text: 'hello', start: 2, end: 2.45 },
]

test('segment, seek and export timed words', () => {
  const cues = segmentCaptions(words)
  expect(cues.map(c => c.text)).toEqual(['你好', 'hello'])
  expect(captionAt(cues, 0.4)?.word?.text).toBe('好')
  expect(captionAt(cues, 0.8)).toBeUndefined()
  expect(exportCaptions(cues, 'srt')).toContain('00:00:02,000 --> 00:00:02,450')
  expect(exportCaptions(cues, 'vtt')).toStartWith('WEBVTT\n\n1\n00:00:00.000')
  expect(segmentCaptions(words, {maxChars: 1})).toHaveLength(3)
})

test('replace drafts, preserve committed cues after stop, reset on restart', async () => {
  const { client, partial, final } = session()
  const captions = createLiveCaptions(client)
  captions.connect()
  await client.start()
  partial('你', words.slice(0, 1))
  partial('你好', words.slice(0, 2))
  expect(captions.getSnapshot().draft[0]?.text).toBe('你好')
  final('你好', words.slice(0, 2))
  final('你好 hello', words.slice(2))
  await client.stop()
  expect(captions.getSnapshot().cues).toHaveLength(2)
  expect(captions.getSnapshot().draft).toHaveLength(0)
  await client.start()
  expect(captions.getSnapshot().cues).toHaveLength(0)
  captions.dispose()
  await client.stop()
})

test('rolling views bound cue history without mutating snapshots', async () => {
  const { client, final } = session()
  const captions = createLiveCaptions(client, { maxCues: 1 })
  captions.connect()
  await client.start()
  final('你好', words.slice(0, 2))
  const previous = captions.getSnapshot()
  final('你好 hello', words.slice(2))
  expect(previous.cues[0]?.text).toBe('你好')
  expect(captions.getSnapshot().cues.map(c => c.text)).toEqual(['hello'])
  await client.stop()
  captions.dispose()
})
