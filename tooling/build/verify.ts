import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, mkdirSync, symlinkSync, realpathSync } from 'node:fs'
import { mkdtempSync, writeFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, basename } from 'node:path'

const cwd = mkdtempSync(resolve(tmpdir(), 'voxkit-consumer-'))
const entries: Record<string, string> = {}
for (const directory of readdirSync('packages')) {
  const { name, version } = await Bun.file('packages/' + directory + '/package.json').json()
  const filename = name.replace('@', '').replace('/', '-') + '-' + version + '.tgz'
  entries[name] = 'file:' + resolve('artifacts', filename).replaceAll('\\', '/')
}
const manifest = { private: true, type: 'module', dependencies: entries, overrides: entries }
writeFileSync('artifacts/local-dependencies.json', JSON.stringify(entries, null, 2))
writeFileSync(resolve(cwd, 'package.json'), JSON.stringify(manifest))
writeFileSync(resolve(cwd, 'check.mjs'), `
import assert from 'node:assert/strict'
import { createVoice, createVoiceForm } from 'voxkit'
import { createVoiceForm as subpath } from 'voxkit/forms'
import { createVoiceForm as scoped } from '@voxkit/forms'
import { createVoiceMock } from 'voxkit/testing'
import { createVoiceInspector } from 'voxkit/devtools'
import { createActivityMock } from '@voxkit/testing'
import { mountDevtools } from '@voxkit/devtools'
import { tinyasr } from 'voxkit/tinyasr'
import { reactHookForm } from 'voxkit/react-hook-form'
assert.equal(createVoiceForm, subpath)
assert.equal(subpath, scoped)
assert.equal(typeof reactHookForm, 'function')
const mock = createVoiceMock()
const inspector = createVoiceInspector(mock.client, { now: mock.now, activity: createActivityMock().activity })
inspector.connect()
await mock.replay([{ type: 'start' }, { type: 'speak', text: 'hi', afterMs: 20 }, { type: 'stop' }])
assert.equal(inspector.getSnapshot().firstFinalMs, 20)
assert.equal(typeof mountDevtools, 'function')
inspector.dispose()
const voice = createVoice(tinyasr({ language: 'en' }))
let value = ''
const controller = createVoiceForm(voice, {
  read: () => value,
  write: (_, text) => { value = text },
}, { name: { parse: String } })
await controller.accept('Alex')
assert.equal(value, 'Alex')
`)
for (const cmd of [[process.execPath, 'install', '--offline'], ['node', 'check.mjs']]) {
  const result = Bun.spawnSync(cmd, { cwd })
  if (result.exitCode) throw Error(result.stderr.toString())
}
console.log('Verified', Object.keys(entries).length, 'local packages in', cwd)

const hashes: string[] = []
const imports: string[] = []
for (const [name, spec] of Object.entries(entries)) {
  const dir = resolve(cwd, 'node_modules', name)
  const pkg = JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8'))
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.publishConfig.access, 'public')
  assert.equal(pkg.publishConfig.provenance, true)
  assert.equal(pkg.repository.url, 'git+https://github.com/0x0arash/voxkit.git')
  assert(!pkg.private && pkg.repository.directory && pkg.sideEffects === false)
  for (const [dependency, version] of Object.entries(pkg.dependencies)) {
    const target = JSON.parse(readFileSync(resolve(cwd, 'node_modules', dependency, 'package.json'), 'utf8'))
    assert.equal(version, target.version)
  }
  assert.equal(readFileSync(resolve(dir, 'LICENSE'), 'utf8'), readFileSync('LICENSE', 'utf8'))
  assert(readFileSync(resolve(dir, 'README.md'), 'utf8').includes(name))
  for (const [key, paths] of Object.entries<{types: string, import: string}>(pkg.exports)) {
    for (const path of [paths.types, paths.import]) assert(existsSync(resolve(dir, path)), path)
    imports.push(name + key.slice(1))
  }
  const check = Bun.spawnSync(['npm', 'pack', '--dry-run', '--offline', '--ignore-scripts', '--json', spec.slice(5)])
  assert.equal(check.exitCode, 0, check.stderr.toString())
  const [report] = JSON.parse(check.stdout.toString())
  const bytes = readFileSync(spec.slice(5))
  assert.equal(report.integrity, 'sha512-' + createHash('sha512').update(bytes).digest('base64'))
  hashes.push(createHash('sha256').update(bytes).digest('hex') + '  ' + basename(spec.slice(5)))
  assert.equal(report.name, name)
  assert.equal(report.version, pkg.version)
  for (const {path} of report.files) assert(/^(LICENSE|README\.md|package\.json|dist\/[\w-]+\.(js|d\.ts))$/.test(path), path)
}
// Resolve optional peers only after the core-only runtime test.
for (const peer of ['@types/react', 'react', 'react-hook-form', 'tinyasr-web', '@ozymandiasthegreat/vad']) {
  const dest = resolve(cwd, 'node_modules', peer)
  if (!existsSync(dest)) {
    mkdirSync(resolve(dest, '..'), { recursive: true })
    symlinkSync(realpathSync('node_modules/' + peer), dest, 'junction')
  }
}
writeFileSync(resolve(cwd, 'consumer.ts'), imports.map((id, i) => "export * as api" + i + " from '" + id + "'").join('\n'))
const check = Bun.spawnSync(['node', resolve('node_modules/typescript/bin/tsc'), '--strict', '--target', 'es2022', '--module', 'nodenext', '--noEmit', 'consumer.ts'], { cwd })
assert.equal(check.exitCode, 0, check.stdout.toString() + check.stderr.toString())
writeFileSync('artifacts/SHA256SUMS', hashes.sort().join('\n') + '\n')
console.log('npm pack dry runs passed. Strict consumer compiled', imports.length, 'entry points.')
