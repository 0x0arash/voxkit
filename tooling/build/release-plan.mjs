import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

export const initialOrder = [
  'core', 'activity', 'captions', 'commands', 'forms', 'input', 'search', 'tinyasr',
  'devtools', 'react', 'react-hook-form', 'testing', 'webrtc',
]

export const order = initialOrder.flatMap(key => key === 'react' ? ['microphone', key] : [key])

export function inspect(directory, subjects) {
  assert.deepEqual(readdirSync('packages').sort(), [...order].sort())
  const packages = []
  for (const key of order) {
    const name = '@voxkit/' + key
    const manifest = JSON.parse(readFileSync('packages/' + key + '/package.json', 'utf8'))
    const version = manifest.version
    assert.match(version, /^\d+\.\d+\.\d+$/)
    const file = 'voxkit-' + key + '-' + version + '.tgz'
    const path = join(directory, file)
    const data = readFileSync(path)
    const sha256 = createHash('sha256').update(data).digest('hex')
    assert(subjects.some(s => s.digest.sha256 === sha256), 'Unsigned archive: ' + file)
    const pkg = JSON.parse(execFileSync('tar', ['-xOf', path, 'package/package.json'], { encoding: 'utf8' }))
    assert.equal(pkg.name, name)
    assert.equal(pkg.version, version)
    assert.equal(pkg.repository.url, 'git+https://github.com/0x0arash/voxkit.git')
    assert.equal(pkg.repository.directory, 'packages/' + key)
    assert.equal(pkg.publishConfig.provenance, true)
    assert.equal(pkg.publishConfig.access, 'public')
    assert(!pkg.private)
    for (const [dep, range] of Object.entries(pkg.dependencies ?? {})) {
      assert(packages.some(p => p.name === dep && p.version === range), 'Unresolved dependency ' + dep)
    }
    packages.push({ file, name, version, sha256, integrity: 'sha512-' + createHash('sha512').update(data).digest('base64') })
  }
  assert.equal(subjects.length, order.length)
  return packages
}

export function decide(candidate, registry) {
  if (!registry) return 'initialize'
  const existing = registry.versions?.[candidate.version]
  if (existing) {
    assert.equal(existing.dist?.integrity, candidate.integrity, candidate.name + ' already has different content')
    return 'skip'
  }
  const latest = registry['dist-tags']?.latest
  if (latest && /^\d+\.\d+\.\d+$/.test(latest)) {
    const current = latest.split('.').map(Number)
    const difference = candidate.version.split('.').map((part, i) => Number(part) - current[i]).find(n => n !== 0)
    assert(difference > 0, 'Refusing to move latest backwards for ' + candidate.name)
  }
  return 'publish'
}
