import { mkdtempSync, writeFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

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
