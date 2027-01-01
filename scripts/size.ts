import { gzipSync } from 'node:zlib'

for (const name of ['index', 'react', 'tinyasr']) {
  const result = await Bun.build({
    entrypoints: ['./dist/' + name + '.js'],
    external: ['react', 'tinyasr-web'],
    target: 'browser', minify: true,
  })
  const output = result.outputs[0]
  if (!output || !result.success) throw new AggregateError(result.logs)
  const bytes = gzipSync(await output.text()).length
  console.log(name, bytes, 'bytes gzip excluding peers')
  if (name === 'index' && bytes > 5120) throw new Error('Core exceeds 5 KiB')
}
