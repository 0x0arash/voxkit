import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const target = 'apps/docs/content/docs/reference.mdx'
const blocks = [
  '---\ntitle: Public API reference\ndescription: Signatures generated from the published TypeScript declarations.\n---',
  'Use the package names below for direct imports. The umbrella entry also re-exports the framework-independent features. Relative imports inside declarations refer to files within that package.',
]
for (const dir of readdirSync('packages').sort()) {
  const pkg = JSON.parse(readFileSync('packages/' + dir + '/package.json', 'utf8'))
  const paths = new Map(Object.entries<{ types: string }>(pkg.exports).map(([key, value]) =>
    [value.types.slice(7), pkg.name + key.slice(1)]))
  const dist = 'packages/' + dir + '/dist/'
  blocks.push('## ' + pkg.name)
  for (const file of readdirSync(dist).filter(n => n.endsWith('.d.ts')).sort()) {
    const code = readFileSync(dist + file, 'utf8').replaceAll('\r\n', '\n').trim()
    const label = file === 'index.d.ts' ? 'Main entry' : paths.get(file) ?? file + ' (supporting types)'
    blocks.push('### ' + label + '\n\n```ts\n' + code + '\n```')
  }
}
const generated = blocks.join('\n\n') + '\n'
if (process.argv.includes('--write')) writeFileSync(target, generated)
else if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== generated)
  throw Error('Public API drift. Review the declarations before running bun run api:update.')
