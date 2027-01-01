import { cpus, arch, platform } from 'node:os'
import { mkdirSync } from 'node:fs'
import { captionAt, segmentCaptions } from '@voxkit/captions'
import { createCommandMatcher } from '@voxkit/commands'
import { insertSpeech } from '@voxkit/input'
import { createVoiceMock } from '@voxkit/testing'
import { createWebRTCDetector } from '@voxkit/webrtc'

const results: { operation: string; iterations: number; medianUs: number; p95Us: number }[] = []
let checksum = 0
function bench(operation: string, iterations: number, fn: (index: number) => number) {
  const samples: number[] = []
  for (let batch = -6; batch < 31; batch++) {
    const start = Bun.nanoseconds()
    for (let i = 0; i < iterations; i++) checksum += fn(i)
    const us = (Bun.nanoseconds() - start) / iterations / 1000
    if (batch >= 0) samples.push(us)
  }
  samples.sort((a, b) => a - b)
  results.push({ operation, iterations, medianUs: +samples[15]!.toFixed(4), p95Us: +samples[29]!.toFixed(4) })
}

const mock = createVoiceMock()
await mock.client.start()
const field = { value: 'x'.repeat(512), start: 200, end: 220 }
const commands = Object.fromEntries(Array.from({ length: 100 }, (_, i) => ['open page' + i, () => {}]))
const match = createCommandMatcher(commands)
const words = Array.from({ length: 1000 }, (_, i) => ({ text: 'hello', start: i / 4, end: (i + 1) / 4 }))
const cues = segmentCaptions(words)
const detector = await createWebRTCDetector()
const pcm = Float32Array.from({ length: 320 }, (_, i) => 0.25 * Math.sin(i / 8))
try {
  bench('Insert at selection (512 chars)', 10000, i => insertSpeech(field, String(i)).value.length)
  bench('Match last of 100 commands', 1000, () => match('Open page99!')!.length)
  bench('Segment 1,000 words', 100, () => segmentCaptions(words).length)
  bench('Seek timed word (1,000 words)', 5000, i => captionAt(cues, i % 1000 / 4)!.word!.text.length)
  bench('WebRTC VAD (20 ms frame)', 1000, () => detector.process(pcm).level)
  for (const n of [1, 10, 100]) {
    const unsubscribe = Array.from({ length: n }, () => mock.client.subscribe(() => { checksum += mock.client.getSnapshot().partial.length }))
    bench('Draft to ' + n + ' subscriber(s)', 5000, i => { mock.partial(i % 2 ? 'hello' : 'hello world'); return i })
    unsubscribe.forEach(fn => fn())
  }
} finally {
  detector.dispose()
  await mock.client.dispose()
}
if (!Number.isFinite(checksum) || !checksum) throw Error('Invalid benchmark output')
const report = { runtime: 'Bun ' + Bun.version, platform: platform() + ' ' + arch(),
  cpu: cpus()[0]?.model, warmups: 6, samples: 31, results }
mkdirSync('artifacts', { recursive: true })
await Bun.write('artifacts/benchmarks.json', JSON.stringify(report, null, 2) + '\n')
console.table(results)
