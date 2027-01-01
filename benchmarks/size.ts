import { gzipSync } from 'node:zlib'

const budgets = {
  microphone: 2250, testing: 3300, devtools: 3500, core: 2350, react: 4650, forms: 1550, 'react-hook-form': 500, tinyasr: 1450, input: 1000,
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
  const code = await output.text()
  if (!['testing', 'devtools'].includes(name) && /Voxkit DevTools|Start the mock session|Committed transcript/.test(code))
    throw new Error(name + ' bundled development utilities')
  const bytes = gzipSync(code).length
  console.log(name, bytes, 'bytes gzip excluding peers')
  if (bytes > budget) throw new Error(name + ' exceeds gzip budget of ' + budget)
}

const consumer = await Bun.build({
  entrypoints: ['./benchmarks/consumer.js'],
  target: 'browser', minify: true,
})
const code = await consumer.outputs[0]?.text()
if (!consumer.success || !code || /Invalid parameter|AbortController|tinyasr-web|createContext|WEBVTT|voxkit-frames|minSpeechMs|autoAdvance/.test(code))
  throw new Error('Pure input helper pulled in unrelated modules')
console.log('insertSpeech alone', gzipSync(code).length, 'bytes gzip')

for (const name of ['voice', 'forms']) {
  const bundle = await Bun.build({
    entrypoints: ['./benchmarks/' + name + '.ts'], target: 'browser', external: ['react'], minify: true,
  })
  const js = await bundle.outputs[0]?.text()
  if (!js || !bundle.success || /tinyasr-web|voxkit-frames|WEBVTT|minSpeechMs|Invalid parameter|setSelectionRange/.test(js))
    throw new Error('Unexpected dependency in ' + name)
  if (/getUserMedia|createMediaStreamDestination|devicechange|setPointerCapture/.test(js)) throw new Error('Unused microphone controls in ' + name)
  if (name === 'voice' && /autoAdvance/.test(js)) throw new Error('Basic hook bundled forms')
  const size = gzipSync(js).length
  console.log('React consumer', name, size, 'bytes gzip excluding React')
  if (size > (name === 'voice' ? 600 : 2300)) throw new Error('Consumer budget exceeded')
}
