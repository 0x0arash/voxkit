import { gzipSync } from 'node:zlib'

const budgets = {
  voxkit: 5120, core: 1400, react: 3400, tinyasr: 1100, input: 1000,
  commands: 1200, search: 850, captions: 1400, activity: 1050, webrtc: 1500,
}
for (const [name, budget] of Object.entries(budgets)) {
  const result = await Bun.build({
    entrypoints: ['./packages/' + name + '/dist/index.js'],
    external: ['react', 'tinyasr-web', '@ozymandiasthegreat/vad'],
    target: 'browser', minify: true,
  })
  const output = result.outputs[0]
  if (!output || !result.success) throw new AggregateError(result.logs)
  const bytes = gzipSync(await output.text()).length
  console.log(name, bytes, 'bytes gzip excluding peers')
  if (bytes > budget) throw new Error(name + ' exceeds gzip budget of ' + budget)
}

const consumer = await Bun.build({
  entrypoints: ['./benchmarks/consumer.js'],
  target: 'browser', minify: true,
})
const code = await consumer.outputs[0]?.text()
if (!consumer.success || !code || /Invalid parameter|AbortController|tinyasr-web|createContext|WEBVTT|voxkit-frames|minSpeechMs/.test(code))
  throw new Error('Pure input helper pulled in unrelated modules')
console.log('insertSpeech alone', gzipSync(code).length, 'bytes gzip')
