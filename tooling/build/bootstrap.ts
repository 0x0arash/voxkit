import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, mkdtempSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { initialOrder as order } from './release-plan.mjs'

export const version = '1.0.0-rc.0'
const registry = 'https://registry.npmjs.org/'
const repository = '0x0arash/voxkit'
const workflow = 'release.yml'
const environment = 'npm'
const directory = 'artifacts/bootstrap'
const flags = ['--registry=' + registry, '--logs-max=0']
type Candidate = { name: string; path: string; integrity: string }
type Metadata = { name: string; versions: Record<string, { dist: { integrity: string } }>; 'dist-tags': Record<string, string> }
type Trust = 'create' | 'matched' | 'receipt'
type Step = Candidate & { publish: boolean; trust: Trust }
type Operations = {
  metadata(name: string): Promise<Metadata | null>
  trust(candidate: Candidate): Trust
  run(args: string[]): void
  record(candidate: Candidate): void
  log(message: string): void
}

function digest(file: string, algorithm: 'sha256' | 'sha512') {
  return createHash(algorithm).update(readFileSync(file)).digest(algorithm === 'sha256' ? 'hex' : 'base64')
}

function archives(): Candidate[] {
  const checksums = readFileSync(directory + '/SHA256SUMS', 'utf8').trim().split(/\r?\n/)
  assert.equal(checksums.length, 13)
  const snapshot = mkdtempSync(join(tmpdir(), 'voxkit-initial-'))
  return order.map(key => {
    const name = '@voxkit/' + key
    const file = 'voxkit-' + key + '-' + version + '.tgz'
    const path = join(snapshot, file)
    copyFileSync(join(directory, file), path)
    assert(checksums.includes(digest(path, 'sha256') + '  ' + file), 'Checksum mismatch: ' + file)
    const packed = Bun.spawnSync(['tar', '-xOf', path, 'package/package.json'])
    assert.equal(packed.exitCode, 0)
    const pkg = JSON.parse(packed.stdout.toString())
    assert.equal(pkg.name, name)
    assert.equal(pkg.version, version)
    assert.equal(pkg.repository.url, 'git+https://github.com/' + repository + '.git')
    assert.deepEqual(pkg.publishConfig, { access: 'public', tag: 'next' })
    assert(!pkg.private && !pkg.scripts)
    return { name, path, integrity: 'sha512-' + digest(path, 'sha512') }
  })
}

export function matchesTrust(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return item.type === 'github' && item.repository === repository &&
    item.file === workflow && item.environment === environment &&
    Array.isArray(item.permissions) && item.permissions.includes('createPackage') &&
    item.permissions.every(p => p === 'createPackage' || p === 'createStagedPackage')
}

function checkExisting(pkg: Candidate, data: Metadata) {
  assert.equal(data.name, pkg.name)
  assert.equal(data.versions?.[version]?.dist?.integrity, pkg.integrity,
    pkg.name + ': existing package or candidate differs. Inspect npm before continuing.')
  assert.equal(data['dist-tags']?.next, version, pkg.name + ': unexpected next tag')
  assert(!data.versions['1.0.0'], pkg.name + ': stable version already exists')
}

export async function bootstrap(packages: Candidate[], ops: Operations, apply: boolean) {
  const expected = order.map(key => '@voxkit/' + key)
  assert.equal(expected.length, 13)
  assert.deepEqual(packages.map(p => p.name), expected)
  // Check the entire set before the first write. Only reads run concurrently.
  const plan: Step[] = []
  const concurrency = 4
  for (let i = 0; i < packages.length; i += concurrency) {
    const batch = packages.slice(i, i + concurrency)
    const results = await Promise.all(batch.map(p => ops.metadata(p.name)))
    for (const [index, pkg] of batch.entries()) {
      const data = results[index]
      if (data) checkExisting(pkg, data)
      const trust = data ? ops.trust(pkg) : 'create'
      plan.push({ ...pkg, publish: !data, trust })
      ops.log(pkg.name + '  ' + (data ? 'already published' : 'publish ' + version) + '  trust: ' + trust)
    }
  }
  if (!apply) return
  for (const pkg of plan) {
    if (!pkg.publish) continue
    ops.log('Publishing ' + pkg.name + '@' + version + ' under next')
    ops.run(['publish', pkg.path, '--access=public', '--tag=next', '--ignore-scripts', '--provenance=false'])
  }
  // npm can return a temporary stage placeholder while processing an accepted upload.
  for (const pkg of plan) {
    if (!pkg.publish) continue
    ops.log('Verifying ' + pkg.name)
    let published = await ops.metadata(pkg.name)
    for (let attempt = 0; attempt < 60; attempt++) {
      if (published && Object.keys(published.versions).some(key => key !== '0.0.0-stage')) break
      await Bun.sleep(5000)
      published = await ops.metadata(pkg.name)
    }
    assert(published?.versions[version], pkg.name + ': waiting for registry visibility. Rerun after propagation.')
    checkExisting(pkg, published)
  }
  for (const pkg of plan) {
    if (pkg.trust !== 'create') continue
    ops.log('Configuring ' + pkg.name + ' for ' + repository + ' / ' + workflow + ' / ' + environment)
    ops.run(['trust', 'github', pkg.name, '--repo', repository, '--file', workflow,
      '--env', environment, '--allow-publish', '--yes'])
    ops.record(pkg)
  }
}

async function metadata(name: string): Promise<Metadata | null> {
  const url = registry + name.replace('/', '%2F')
  const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (response.status === 404) {
    const body = await response.json() as { error?: string }
    assert.equal(body.error, 'Not found', 'Unrecognized registry response')
    return null
  }
  if (!response.ok) throw Error(name + ': registry returned ' + response.status)
  return await response.json() as Metadata
}

function query(...args: string[]) {
  const result = Bun.spawnSync(['npm', ...args, '--json', ...flags])
  // Do not forward captured npm error bodies, which can include MFA URLs.
  const body = result.stdout.toString().trim()
  if (result.exitCode !== 0) {
    if (/\bEOTP\b/.test(body + result.stderr.toString())) throw Error('EOTP')
    throw Error('npm ' + args.join(' ') + ' failed. Check npm login and package permissions.')
  }
  if (!body) return []
  // npm trust list emits a separate JSON object per publisher.
  try { return JSON.parse(body) } catch {
    return JSON.parse('[' + body.replace(/}\s*\n\s*{/g, '},{') + ']')
  }
}

function interactive(args: string[]) {
  const result = Bun.spawnSync(['npm', ...args, ...flags], {
    stdin: 'inherit', stdout: 'inherit', stderr: 'inherit',
  })
  if (result.exitCode !== 0) throw Error('npm ' + args[0] + ' failed. Resolve the issue and rerun.')
}

async function main() {
  const args = Bun.argv.slice(2)
  const apply = args.length === 1 && args[0] === '--apply'
  if (args.length && !apply) throw Error('Usage: bun run bootstrap:npm [--apply]')
  const receiptsFile = directory + '/trust-receipts.json'
  const receipts: Record<string, number> = existsSync(receiptsFile)
    ? JSON.parse(readFileSync(receiptsFile, 'utf8')) : {}
  const receipt = (pkg: Candidate) => [pkg.name, pkg.integrity, repository, workflow, environment].join('|')
  function trust(pkg: Candidate): Trust {
    try {
      const values = [query('trust', 'list', pkg.name)].flat()
      if (!values.length) return 'create'
      assert(values.length === 1 && matchesTrust(values[0]), pkg.name + ': unexpected trust configuration. Review it on npm.')
      return 'matched'
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'EOTP') throw error
      const age = Date.now() - (receipts[receipt(pkg)] ?? 0)
      if (age >= 0 && age < 48 * 3600000) return 'receipt'
      if (!apply) throw Error(pkg.name + ': trust lookup requires MFA. Retry interactively with --apply.')
      // npm requires both stdout and stdin attached to the terminal for MFA.
      interactive(['trust', 'list', pkg.name])
      const answer = prompt('For ' + pkg.name + ': type empty if none, or matched for the exact GitHub release.yml / npm publisher with publish access.')
      if (answer === 'empty') return 'create'
      if (answer === 'matched') return 'matched'
      throw Error('No trust changes made. Review the configuration on npm.')
    }
  }
  if (apply) {
    assert(process.stdin.isTTY && process.stdout.isTTY && !process.env.CI, 'Apply requires an interactive local terminal')
    const configured = Bun.spawnSync(['npm', 'config', 'get', '@voxkit:registry'])
    assert(configured.exitCode === 0 && ['undefined', registry, registry.slice(0, -1)].includes(configured.stdout.toString().trim()),
      'Unexpected @voxkit registry override')
    const user = query('whoami')
    assert.equal(user, 'arashgh', 'Expected npm account arashgh')
    assert.equal(query('org', 'ls', 'voxkit')[user], 'owner', 'Expected @voxkit owner')
    console.log('Public prereleases and npm publisher grants will be created for 13 @voxkit packages.')
  } else console.log('Read-only npm preview. No publishing or trust changes.')
  await bootstrap(archives(), {
    metadata, trust, run: interactive, log: console.log,
    record(pkg) {
      receipts[receipt(pkg)] = Date.now()
      writeFileSync(receiptsFile, JSON.stringify(receipts, null, 2) + '\n')
    },
  }, apply)
  console.log(apply ? 'Bootstrap finished. Verify trust records before the stable release.' : 'Preview complete. No npm writes.')
}

if (import.meta.main) await main()
