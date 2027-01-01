import { gzipSync } from 'node:zlib'

for (const name of ['index', 'react', 'tinyasr', 'input', 'commands', 'search', 'captions', 'activity', 'webrtc']) {
  const result = await Bun.build({
    entrypoints: ['./dist/' + name + '.js'],
    external: ['react', 'tinyasr-web', '@ozymandiasthegreat/vad'],
    target: 'browser', minify: true,
  })
  const output = result.outputs[0]
  if (!output || !result.success) throw new AggregateError(result.logs)
  const bytes = gzipSync(await output.text()).length
  console.log(name, bytes, 'bytes gzip excluding peers')
  if (name === 'index' && bytes > 5120) throw new Error('Core exceeds 5 KiB')
}

const consumer = await Bun.build({
  entrypoints: ['./scripts/consumer.js'],
  target: 'browser', minify: true,
})
const code = await consumer.outputs[0]?.text()
if (!consumer.success || !code || /Invalid parameter|AbortController|tinyasr-web|createContext|WEBVTT|voxkit-frames|minSpeechMs/.test(code))
  throw new Error('Pure input helper pulled in unrelated modules')
console.log('insertSpeech alone', gzipSync(code).length, 'bytes gzip')
