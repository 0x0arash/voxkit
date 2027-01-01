// Produces local prerelease tarballs only. No npm staging, trust or publishing calls.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { initialOrder as order } from './release-plan.mjs'

const base = mkdtempSync(resolve(tmpdir(), 'voxkit-rc-'))
const destination = resolve('artifacts', 'bootstrap')
mkdirSync(destination, { recursive: true })
const hashes = []
for (const key of order) {
  const src = resolve('packages', key)
  const cwd = resolve(base, key)
  mkdirSync(cwd)
  const pkg = JSON.parse(readFileSync(resolve(src, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@voxkit/' + key)
  assert.equal(pkg.version, '1.0.0')
  pkg.version += '-rc.0'
  for (const dep of Object.keys(pkg.dependencies)) {
    assert(order.includes(dep.replace('@voxkit/', '')))
    pkg.dependencies[dep] = pkg.version
  }
  // This one-time local candidate cannot claim GitHub-hosted provenance.
  pkg.publishConfig = { access: 'public', tag: 'next' }
  delete pkg.scripts
  writeFileSync(resolve(cwd, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  for (const file of ['LICENSE', 'README.md']) copyFileSync(resolve(src, file), resolve(cwd, file))
  cpSync(resolve(src, 'dist'), resolve(cwd, 'dist'), { recursive: true })
  execFileSync(process.execPath, ['pm', 'pack', '--destination', destination], { cwd, stdio: 'pipe' })
  const file = 'voxkit-' + key + '-' + pkg.version + '.tgz'
  const archive = resolve(destination, file)
  const packed = JSON.parse(execFileSync('tar', ['-xOf', archive, 'package/package.json'], { encoding: 'utf8' }))
  assert.equal(packed.name, pkg.name)
  assert.equal(packed.version, pkg.version)
  assert.deepEqual(packed.dependencies ?? {}, pkg.dependencies)
  assert.equal(packed.publishConfig.tag, 'next')
  hashes.push(createHash('sha256').update(readFileSync(archive)).digest('hex') + '  ' + file)
}
writeFileSync(resolve(destination, 'SHA256SUMS'), hashes.join('\n') + '\n')
console.log('Prepared', hashes.length, 'local candidates in', destination)
