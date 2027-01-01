import assert from 'node:assert/strict'
import { appendFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { inspect, decide } from './release-plan.mjs'

const repo = '0x0arash/voxkit'
const sha = process.env.GITHUB_SHA
assert.equal(process.env.GITHUB_REPOSITORY, repo)
assert.equal(process.env.GITHUB_REF, 'refs/heads/main')
assert.equal(process.env.GITHUB_EVENT_NAME, 'workflow_dispatch')
assert.match(sha, /^[0-9a-f]{40}$/)
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 8_000_000 })
const result = JSON.parse(gh('attestation', 'verify', './artifacts/voxkit-core-' +
  JSON.parse(readFileSync('packages/core/package.json', 'utf8')).version + '.tgz',
  '--repo', repo, '--signer-workflow', repo + '/.github/workflows/ci.yml',
  '--source-ref', 'refs/heads/main', '--source-digest', sha,
  '--deny-self-hosted-runners', '--format', 'json'))
const packages = inspect('artifacts', result[0].verificationResult.statement.subject)
const pending = []
const missing = []
const report = ['## Release preflight', '', '| Package | Version | Decision |', '|---|---|---|']
for (const pkg of packages) {
  const response = await fetch('https://registry.npmjs.org/' + pkg.name.replace('/', '%2F'),
    { signal: AbortSignal.timeout(15000) })
  assert(response.ok || response.status === 404, 'Registry check failed: ' + pkg.name)
  const action = decide(pkg, response.ok ? await response.json() : null)
  report.push('| ' + pkg.name + ' | ' + pkg.version + ' | ' + action + ' |')
  if (action === 'initialize') missing.push(pkg.name)
  if (action === 'publish') pending.push(pkg.sha256 + ':' + pkg.file)
}
console.log(report.join('\n'))
appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.join('\n') + '\n')
if (missing.length && process.env.MODE === 'publish')
  throw Error('First publication required before trusted release: ' + missing.join(', '))
appendFileSync(process.env.GITHUB_OUTPUT, 'plan=' + (missing.length ? '' : pending.join(' ')) + '\n')
